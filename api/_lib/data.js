const { verifyToken, verifyAdminToken, parseCookies } = require('./common/auth');
const { queryKV } = require('./common/redis');

let seedStrategies = [];
try {
    seedStrategies = require('../../strategies.js');
} catch (e) {
    console.warn("Could not require strategies.js statically:", e.message);
}

const TENTATIVE_HOLIDAYS_2027 = {
    "2027-01-26": "Republic Day",
    "2027-03-10": "Id-ul-Fitr (Ramzan Eid) (Tentative)",
    "2027-03-22": "Holi (Tentative)",
    "2027-03-26": "Good Friday",
    "2027-04-14": "Dr. Baba Saheb Ambedkar Jayanti",
    "2027-04-15": "Ram Navami (Tentative)",
    "2027-04-19": "Mahavir Jayanti (Tentative)",
    "2027-05-17": "Bakri Id (Eid-ul-Zuha) (Tentative)",
    "2027-06-16": "Muharram (Tentative)",
    "2027-10-29": "Diwali (Tentative - Muhurat Trading)"
};

let seedHolidays = {};
try {
    seedHolidays = require('../../holidays.js');
} catch (e) {
    console.warn("Could not require holidays.js statically:", e.message);
}

async function runStrategiesMigration() {
    try {
        if (Array.isArray(seedStrategies) && seedStrategies.length > 0) {
            await queryKV(['SET', 'strategies', JSON.stringify(seedStrategies)]);
            console.log("Migration: strategies.js imported to Vercel KV via require");
            return seedStrategies;
        }
    } catch (e) {
        console.error("Strategies migration failed:", e);
    }
    return null;
}

async function runHolidaysMigration() {
    try {
        if (seedHolidays && typeof seedHolidays === 'object') {
            await queryKV(['SET', 'holidays', JSON.stringify(seedHolidays)]);
            console.log("Migration: holidays.js imported to Vercel KV via require");
            return seedHolidays;
        }
    } catch (e) {
        console.error("Holidays migration failed:", e);
    }
    return null;
}

module.exports = async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    try {
        const cookies = parseCookies(req.headers.cookie);
        const token = cookies['session_token'];
        const adminToken = cookies['admin_token'];
        
        const userPhone = token ? verifyToken(token) : null;
        const isAdmin = verifyAdminToken(adminToken);
        
        if (!userPhone && !isAdmin) {
            return res.status(401).json({ error: 'Unauthorized. Please login first.' });
        }

        // Check if System Admin-Only (Maintenance) Mode is active
        let adminOnlyMode = false;
        try {
            const aomRes = await queryKV(['GET', 'system:admin_only_mode']);
            adminOnlyMode = aomRes === 'true' || aomRes === '1';
        } catch (e) {}

        if (adminOnlyMode && !isAdmin) {
            return res.status(503).json({
                error: 'System Under Maintenance',
                maintenance: true,
                adminOnlyMode: true,
                message: 'TTS Strategies is temporarily restricted to administrators for scheduled maintenance. Please check back shortly.'
            });
        }

        // Support POST /api/data for saving user trading capital or accepting terms
        if (req.method === 'POST') {
            const body = req.body || {};
            const phoneKey = userPhone || (isAdmin ? 'admin' : 'unknown');

            // 1. Accept Terms of Service & Privacy Disclaimers
            if (body.action === 'accept_terms') {
                const consentData = {
                    accepted: true,
                    version: body.version || '1.0',
                    acceptedAt: new Date().toISOString(),
                    ip: req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown'
                };
                await queryKV(['HSET', 'user_terms_consent', phoneKey, JSON.stringify(consentData)]);
                return res.status(200).json({ success: true, termsConsent: consentData });
            }

            // 2. Save User Trading Capital
            const capital = parseFloat(body.capital);
            if (isNaN(capital) || capital < 0) {
                return res.status(400).json({ error: 'Invalid capital amount' });
            }
            await queryKV(['HSET', 'user_capital', phoneKey, String(capital)]);
            return res.status(200).json({ success: true, capital });
        }

        // Log active session auth event once per 15 minutes per user
        if (userPhone && !isAdmin && userPhone !== 'Admin' && userPhone.toLowerCase() !== 'admin') {
            try {
                const lockKey = `auth_session_log:${userPhone}`;
                const hasLogged = await queryKV(['GET', lockKey]);
                if (!hasLogged) {
                    await queryKV(['SET', lockKey, '1', 'EX', '900']);
                    const logEntry = { phone: userPhone, method: 'session', timestamp: new Date().toISOString() };
                    await queryKV(['LPUSH', 'auth_audit_logs', JSON.stringify(logEntry)]);
                    await queryKV(['LTRIM', 'auth_audit_logs', 0, 999]);
                }
            } catch (e) {}
        }

        let strategiesData = null;
        let holidaysData = null;

        try {
            // Fetch strategies from KV
            const stratRes = await queryKV(['GET', 'strategies']);
            if (stratRes) {
                try {
                    strategiesData = JSON.parse(stratRes);
                } catch (parseErr) {
                    console.error("Failed to parse strategies from Redis (corrupted). Deleting key for automatic migration fallback:", parseErr);
                    try {
                        await queryKV(['DEL', 'strategies']);
                    } catch (delErr) {
                        console.error("Failed to delete corrupted strategies key:", delErr);
                    }
                }
            } 
            
            if (!strategiesData) {
                strategiesData = await runStrategiesMigration();
            }

            // Automatic Migration: Update Blaze Butterfly strikes and legs in Redis KV
            if (Array.isArray(strategiesData)) {
                let blazeUpdated = false;
                strategiesData.forEach(strat => {
                    if (strat && (strat.id === 'biweekly-blazeBF-1' || strat.name === 'Blaze Butterfly')) {
                        if (strat.strike_example && strat.strike_example.ATM === 23100) {
                            strat.strike_example.ATM = 23000;
                            strat.strike_example.notes = "If ATM is 23050, consider 23000 as ATM (50 points lower for PE to stay further OTM)";
                            strat.strike_example.PE = ["Buy 1 22800 PE", "Sell 2 22600 PE", "Buy 1 22200 PE"];
                            blazeUpdated = true;
                        }
                        if (strat.setup && Array.isArray(strat.setup.PE) && strat.setup.PE.some(l => l.includes('ATM-600') || l.includes('Sell 3'))) {
                            strat.setup.PE = ["Buy 1 ATM-200", "Sell 2 ATM-400", "Buy 1 ATM-800"];
                            strat.setup.notes = "1) pick only multiple of 100 strikes; since it is biweekly; if ATM is 23050; consider it as 23000 (50 points lower for PE to stay further OTM); Don't trade if Tuesday is holiday";
                            blazeUpdated = true;
                        }
                    }
                });
                if (blazeUpdated) {
                    try {
                        queryKV(['SET', 'strategies', JSON.stringify(strategiesData)]).then(() => {
                            console.log("Updated Blaze Butterfly strikes and legs in Redis KV");
                        }).catch(e => {
                            console.error("Failed to update Blaze Butterfly in Redis:", e);
                        });
                    } catch (e) {
                        console.error("Failed to trigger update Blaze Butterfly in Redis:", e);
                    }
                }
            }

            // Automatic Migration: Rename "Broken Wing" -> "Sensex Raise Ratio" and sync Raise Ratio rules in Redis KV
            if (Array.isArray(strategiesData)) {
                let raiseRatioUpdated = false;
                strategiesData.forEach(s => {
                    if (s && (s.id === 'biweekly-broken-wing-3' || s.name === 'Broken Wing')) {
                        const needsUpdate = s.name !== 'Sensex Raise Ratio' ||
                            !s.exit || s.exit.target === '0.6 % Profit' ||
                            (s.exit_rule && s.exit_rule.type === 'next_weekday');
                        if (needsUpdate) {
                            s.id = 'biweekly-broken-wing-3';
                            s.name = 'Sensex Raise Ratio';
                            s.index = 'Sensex (Expiry Thur)';
                            s.rounding_step = 500;
                            s.expiry = 'Weekly';
                            s.dte = '7 DTE';
                            s.day = 'Thur';
                            s.time = '15:30:00';
                            s.type = 'PE Only';
                            s.setup = {
                                PE: ['Buy 1 ATM-500', 'Sell 2 ATM-1000', 'Buy 1 ATM-2000'],
                                notes: "1) Pick only 500-multiple strikes (1:2:1 Put Ratio). 2) Keep 1st Buy Put ~400–500 pts below spot via ATM rounding (e.g., if Spot 73,500–73,900 use 73,500; for PE round down to lower 500-multiple). 3) Skip entire week if any market holiday or major event (Budget/Election) occurs. 4) Fallback entry 3:15–3:20 PM if market close reverts to 3:30 PM."
                            };
                            s.strike_example = {
                                ATM: 87000,
                                notes: "If ATM is not a multiple of 500, round down to the lower 500-multiple for PE to stay further OTM (e.g., Spot 87,300 -> 87,000 base)",
                                PE: ['Buy 1 86500 PE', 'Sell 2 86000 PE', 'Buy 1 85000 PE']
                            };
                            s.conditions = {
                                credit_range: '-0.3 % (Max Debit) to +0.5 % (Max Credit)',
                                refine_credit: 'If Credit > 0.5%, shift all legs 500 points further OTM until <= 0.5%. Do not deploy if Net Debit > 0.3%. Skip entire week on any market holiday or major event (Budget/Election).'
                            };
                            s.exit = {
                                target: '1.0 % Profit (Book >= 0.8% same-day)',
                                sl: '1.0 % Loss',
                                market_move: '1) 1st Buy leg breached on Friday + negative MTM -> Exit immediately (if Mon+ -> Hold till 1% SL). 2) Sell leg breached anytime -> Exit immediately regardless of MTM.',
                                duration: '7 Days (Hold till Weekly Expiry; exit same-day if MTM >= 0.8%, no overnight carry)'
                            };
                            s.deploy_rule = { type: 'expiry_offset', offset_days: -7, monthly_only: false };
                            s.exit_rule = { type: 'before_expiry', days: 0 };
                            raiseRatioUpdated = true;
                        }
                    }
                });
                if (raiseRatioUpdated) {
                    try {
                        await queryKV(['SET', 'strategies', JSON.stringify(strategiesData)]);
                        console.log("Updated 'Broken Wing' -> 'Sensex Raise Ratio' in Redis KV");
                    } catch (e) {
                        console.error("Failed to persist Sensex Raise Ratio migration:", e);
                    }
                }
            }

            // Automatic Migration: Rename "Iron Fly - Nifty" to "Axis Fly - Nifty"
            if (Array.isArray(strategiesData)) {
                let renamed = false;
                strategiesData.forEach(s => {
                    if (s && (s.name === 'Iron Fly - Nifty' || s.id === 'monthly-iron-fly-nifty')) {
                        s.name = 'Axis Fly - Nifty';
                        if (s.id === 'monthly-iron-fly-nifty' || !s.id) {
                            s.id = 'monthly-axis-fly-nifty';
                        }
                        renamed = true;
                    }
                });
                if (renamed) {
                    try {
                        await queryKV(['SET', 'strategies', JSON.stringify(strategiesData)]);
                        console.log("Renamed 'Iron Fly - Nifty' to 'Axis Fly - Nifty' in Redis KV");
                    } catch (e) {
                        console.error("Failed to persist renamed strategy:", e);
                    }
                }

                // Migrate any strategies with time '15:16:00' or '15:16' to '15:30:00' in Redis KV
                let timeUpdated = false;
                (strategiesData || []).forEach(strat => {
                    if (strat && (strat.time === '15:16:00' || strat.time === '15:16')) {
                        strat.time = '15:30:00';
                        timeUpdated = true;
                    }
                });
                if (timeUpdated) {
                    try {
                        await queryKV(['SET', 'strategies', JSON.stringify(strategiesData)]);
                        console.log("Updated entry time from 15:16 to 15:30:00 in Redis KV");
                    } catch (timeErr) {
                        console.error("Failed to persist updated strategy times:", timeErr);
                    }
                }

                // Auto-merge any missing master strategies from seedStrategies into KV
                if (Array.isArray(strategiesData) && Array.isArray(seedStrategies) && seedStrategies.length > 0) {
                    let added = false;
                    seedStrategies.forEach(diskStrat => {
                        const exists = strategiesData.some(s => s && (s.id === diskStrat.id || s.name === diskStrat.name));
                        if (!exists) {
                            strategiesData.push(diskStrat);
                            added = true;
                        }
                    });
                    if (added) {
                        try {
                            await queryKV(['SET', 'strategies', JSON.stringify(strategiesData)]);
                            console.log("Auto-merged missing seed strategies (including Nifty Sniper & Axis Fly) into KV database");
                        } catch (saveErr) {
                            console.error("Failed to persist auto-merged strategies:", saveErr);
                        }
                    }
                }

                // Remove Volcano Calendar from KV strategies if present (pending verification)
                const hadVolcano = strategiesData.some(s => s && (s.id === 'discretionary-volcano-calendar' || s.name === 'Volcano Calendar'));
                if (hadVolcano) {
                    strategiesData = strategiesData.filter(s => s && s.id !== 'discretionary-volcano-calendar' && s.name !== 'Volcano Calendar');
                    try {
                        await queryKV(['SET', 'strategies', JSON.stringify(strategiesData)]);
                        console.log("Removed Volcano Calendar from KV strategies (pending details verification)");
                    } catch (remErr) {
                        console.error("Failed to update KV after removing Volcano Calendar:", remErr);
                    }
                }

                // Remove Batman Up-Move CE Roll Repair from KV strategies if present
                const hadBatmanRepair = strategiesData.some(s => s && (s.id === 'adjustment-batman-repair-ce' || s.name === 'Batman Up-Move CE Roll Repair'));
                if (hadBatmanRepair) {
                    strategiesData = strategiesData.filter(s => s && s.id !== 'adjustment-batman-repair-ce' && s.name !== 'Batman Up-Move CE Roll Repair');
                    try {
                        await queryKV(['SET', 'strategies', JSON.stringify(strategiesData)]);
                        console.log("Removed Batman Up-Move CE Roll Repair from KV strategies");
                    } catch (remErr) {
                        console.error("Failed to update KV after removing Batman Up-Move CE Roll Repair:", remErr);
                    }
                }
            }

            // Fetch holidays from KV
            const holRes = await queryKV(['GET', 'holidays']);
            if (holRes) {
                try {
                    holidaysData = JSON.parse(holRes);
                } catch (parseErr) {
                    console.error("Failed to parse holidays from Redis (corrupted). Deleting key for automatic migration fallback:", parseErr);
                    try {
                        await queryKV(['DEL', 'holidays']);
                    } catch (delErr) {
                        console.error("Failed to delete corrupted holidays key:", delErr);
                    }
                }
            } 
            
            if (!holidaysData) {
                holidaysData = await runHolidaysMigration();
            }

            // One-time merge of tentative 2027 holidays into KV so admin edits later are preserved
            if (holidaysData && typeof holidaysData === 'object') {
                let seeded2027 = null;
                try {
                    seeded2027 = await queryKV(['GET', 'holidays:2027_tentative_v1']);
                } catch (e) {}

                if (!seeded2027) {
                    let updatedHolidays = false;
                    Object.entries(TENTATIVE_HOLIDAYS_2027).forEach(([dateStr, label]) => {
                        if (!holidaysData[dateStr]) {
                            holidaysData[dateStr] = label;
                            updatedHolidays = true;
                        }
                    });
                    try {
                        if (updatedHolidays) {
                            await queryKV(['SET', 'holidays', JSON.stringify(holidaysData)]);
                        }
                        await queryKV(['SET', 'holidays:2027_tentative_v1', '1']);
                    } catch (e) {}
                }
            }
        } catch (dbErr) {
            // Fallback to local files if database is not connected
            console.warn("DB connection failed, using local file fallbacks:", dbErr.message);
        }

        // If fallbacks needed because DB is offline/unconnected
        if (!strategiesData) {
            const strategiesPath = path.join(process.cwd(), 'strategies.js');
            if (fs.existsSync(strategiesPath)) {
                const content = fs.readFileSync(strategiesPath, 'utf8');
                const match = content.match(/(?:const|let)?\s*strategiesData\s*=\s*(\[[\s\S]*\])\s*;?/);
                if (match) {
                    strategiesData = JSON.parse(match[1]);
                }
            }
        }

        if (!holidaysData) {
            const holPath = path.join(process.cwd(), 'holidays.js');
            if (fs.existsSync(holPath)) {
                const content = fs.readFileSync(holPath, 'utf8');
                const match = content.match(/(?:const|let)\s+marketHolidays2026\s*=\s*(\{[\s\S]*?\});/);
                if (match) {
                    holidaysData = JSON.parse(match[1]);
                }
            }
        }

        // Auto-heal/sanitize legacy benchmark ATMs from Redis KV
        if (Array.isArray(strategiesData)) {
            strategiesData.forEach(strat => {
                if (strat.index && strat.index.includes("Bank Nifty")) {
                    if (!strat.strike_example || !strat.strike_example.ATM || strat.strike_example.ATM < 40000) {
                        strat.strike_example = strat.strike_example || {};
                        strat.strike_example.ATM = 57500;
                    }
                }
                if (strat.index && strat.index.includes("Sensex")) {
                    if (!strat.strike_example || !strat.strike_example.ATM || strat.strike_example.ATM < 60000) {
                        strat.strike_example = strat.strike_example || {};
                        strat.strike_example.ATM = 87000;
                    }
                }
            });
        }

        let userPermissions = { catalog: false, journal: false };
        if (isAdmin) {
            userPermissions = { catalog: true, journal: true };
        } else if (userPhone) {
            try {
                const permStr = await queryKV(['HGET', 'user_permissions', userPhone]);
                if (permStr) {
                    const parsedPerm = JSON.parse(permStr);
                    userPermissions = {
                        catalog: parsedPerm.catalog === true,
                        journal: parsedPerm.journal === true
                    };
                }
            } catch (permErr) {
                console.warn("User permissions fetch failed:", permErr.message);
            }
        }

        let userCapital = null;
        let termsConsent = { accepted: false, version: '1.0' };
        try {
            const phoneKey = userPhone || (isAdmin ? 'admin' : null);
            if (phoneKey) {
                const capStr = await queryKV(['HGET', 'user_capital', phoneKey]);
                if (capStr) userCapital = parseFloat(capStr);

                const consentStr = await queryKV(['HGET', 'user_terms_consent', phoneKey]);
                if (consentStr) {
                    try {
                        termsConsent = JSON.parse(consentStr);
                    } catch (e) {}
                }
            }
        } catch (capErr) {
            console.warn("User metadata fetch failed:", capErr.message);
        }

        return res.status(200).json({ 
            strategies: strategiesData || [],
            holidays: holidaysData || {},
            isAdmin: !!isAdmin,
            adminOnlyMode: adminOnlyMode,
            userPhone: userPhone || 'Admin',
            permissions: userPermissions,
            userCapital: userCapital,
            termsConsent: termsConsent
        });

    } catch (error) {
        console.error('Data endpoint error:', error);
        return res.status(500).json({ error: 'Internal Server Error' });
    }
};
