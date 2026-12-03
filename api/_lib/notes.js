const { verifyToken, verifyAdminToken, parseCookies } = require('./common/auth');
const { queryKV } = require('./common/redis');

const SEED_NOTES = [
    {
        id: "note-master-general-rules",
        title: "General Margin & Adjustment Rules",
        category: "Generic",
        strategyId: null,
        updatedAt: "2026-07-28T10:00:00.000Z",
        content: `# General Margin & Adjustment Rules\n\nWelcome to the **TTS Strategy Knowledge Base**. Below are general operational rules applicable across all index option strategies.\n\n---\n\n### 1. Credit Range & Margin Controls\n- **Target Credit:** Always aim for **5% to 6%** net credit deployment.\n- **Refinement Rule:** If initial credit exceeds **6%**, shift all legs **100 points OTM** until credit falls below 6%.\n- **Adjustment Sequence:** Always adjust the **CE side first**, verify credit, and then shift the **PE side** if necessary.\n\n---\n\n### 2. Market Event & Gap Up Protocols\n> [!IMPORTANT]\n> Avoid STBT deployments prior to major RBI policy announcements or union budget releases.\n\n- **Gap Up Notice:** On 1%+ index gap-up opens, do not panic-exit. Allow **15 minutes** for initial volatility contraction before rolling hedges.\n- **Blue Line Refinement:** Overhedge the CE side such that at the CE Buy strike, the position shows only slightly more loss than the PE side.\n`
    },
    {
        id: "note-batman-guidelines",
        title: "Batman 1:3:2 — Trade Blueprints",
        category: "Strategy",
        strategyId: "monthly-batman",
        updatedAt: "2026-07-28T11:30:00.000Z",
        content: `# Batman 1:3:2 — Operational Guidelines\n\nThe **Batman 1:3:2** strategy is deployed on monthly Nifty options **39 to 44 DTE** before expiry.\n\n---\n\n### 🎯 Leg Structure & Ratios\n- **PE Side:** Buy 1 ATM-400 | Sell 3 ATM-600 | Buy 2 ATM-1400\n- **CE Side:** Buy 1 ATM+400 | Sell 3 ATM+600 | Buy 2 ATM+1400\n\n---\n\n### ⚡ Exit Triggers\n| Parameter | Value | Notes |\n|---|---|---|\n| **Target Profit** | 2.0 % | Exit immediately when target hit |\n| **Stop Loss** | 2.5 % | Mandatory risk cutoff |\n| **Holding Duration** | 10 to 15 days | Hold max until 7th of expiry month |\n\n---\n\n### 📸 Execution Screenshot\n> [!TIP]\n> Keep CE hedge Buy lots adjusted to balance delta profile.\n`
    },
    {
        id: "note-nifty-sniper",
        title: "Sniper Nifty Strategy",
        category: "Discretionary",
        strategyId: "discretionary-nifty-sniper",
        updatedAt: "2026-08-03T17:46:00.000Z",
        content: `# Nifty sniper\n\n### Strategy Overview\n- **"Nifty Sniper"**: discretionary intraday strategy using Fixed Range Volume Profile on Nifty Futures\n- **Core concept**: trade fakeouts at the POC (Point of Control), not breakouts\n- **POC** = price level with maximum contracts traded on the previous day\n- Draw POC the evening before using 5-min chart, first to last candle of prior session\n- After marking the line, delete the volume profile to keep the chart clean\n\n---\n\n### 🎯 Setup & Execution Rules\n- **Instrument**: Credit spread on weekly Nifty options (at-the-money short leg, hedge 200 points away)\n- **Bullish Signal**: Breakdown below POC followed by a fakeout back above POC → Sell ATM Put (Bull Put Spread)\n- **Bearish Signal**: Breakout above POC followed by a fakeout back below POC → Sell ATM Call (Bear Call Spread)\n- **Rule**: Do not trade simple reversals at support/resistance; wait for the trap.\n- **Timing Window**: Only trade signals that trigger **before 1:00 PM**; post-1:00 PM signals are skipped (market needs time to move).\n\n---\n\n### ⚡ Exit Triggers\n- **Target Profit**: 1.0% Profit\n- **Stop Loss**: Recent high/low of the fakeout candle\n`
    },
    {
        id: "note-volcano-calendar",
        title: "Volcano calendar strategy",
        category: "Discretionary",
        strategyId: "discretionary-volcano-calendar",
        updatedAt: "2026-10-03T17:47:00.000Z",
        content: `# Low-VIX Rationale and Strategy Context\n\n- **India VIX stuck at 10–12 for ~1.5 months**: premiums too thin for standard option selling\n- **Both positional and intraday sellers struggling**; cash drag compounds the problem\n- **Volcano Calendar designed to work specifically in this low-IV environment**\n  - Positive Vega means rising IV benefits the trade, not hurts it\n  - Ideal entry: VIX in 10–12 range, where IV expansion is more likely than further compression\n  - Caution: deploying when VIX is already elevated risks Vega working against the position\n\n---\n\n# Strategy Identity and Entry Rules\n\n- **Name**: Volcano Calendar (named for the volcano-shaped payoff graph)\n- **Instrument**: Nifty only\n- **Expiry legs**: monthly + next-month (calendar spread component)\n- **Holding period**: 15–20 days maximum\n- **Entry timing**:\n  - Day: last Friday of the month\n  - Live deployment: 3:30–3:35 PM\n  - Backtest benchmark: 3:16 PM (prior market close time; acceptable to use 3:15 PM+)\n`
    },
    {
            "id": "note-sensex-raise-ratio",
            "title": "Sensex Raise Ratio — 1:2:1 Put Ratio",
            "category": "Strategy",
            "strategyId": "biweekly-broken-wing-3",
            "updatedAt": "2026-12-03T18:00:00.000Z",
            "content": "# TTS Raise Ratio (Sensex Weekly Put Ratio)\n\nWed, 02 Dec 26\n\n## Strategy Overview & Market Rationale\n\n- **Origin & Concept:**\n  - Taught by Kundan Prajapati (\"Raise Ratio\" — also written as *Raze Ratio* in the presentation file), structurally similar to the previously covered **Blaze Butterfly**, adapted as a **Sensex Weekly Put Ratio (1:2:1)** strategy.\n  - Note from instructor: \"Raise Ratio\" is simply a distinct naming convention to separate this Sensex weekly Put-side setup from earlier call/butterfly ratio variations.\n- **Zero-Adjustment Weekly Income Engine:**\n  - Designed as a disciplined, **zero-adjustment** weekly strategy on Sensex options (7 DTE cycle).\n  - Instead of adjusting legs intraday when price moves, risk is managed purely through strict **price-cross triggers**, **1% capital stop-loss**, and **event/holiday filters**.\n\n![Raise Ratio Strategy Specifications & Parameters](/assets/notes/raise-ratio/image-101.png)\n\n## Trade Specifications, Entry Timing & CAS Protocol\n\n- **Underlying Index:** **SENSEX** exclusively.\n- **Expiry & Duration:** **Weekly Expiry**, **7 Days** holding duration (**7 DTE**).\n- **Entry Date:** **Thursday (7 DTE)** — enter on expiry day for the *next week's* Thursday weekly expiry.\n  - **Universal Expiry Shift Rule (Strict):** Always count backward **7 DTE** from the target weekly expiry. If the exchange ever shifts Sensex weekly expiry to Monday, Tuesday, or another weekday in the future, shift the entry day accordingly so the trade is always initiated at 7 DTE.\n- **Entry Timing & Closing Auction Session (CAS) Rule:**\n  - **Current Window (Post-CAS 3:40 PM close):** Enter between **03:30 PM and 03:35 PM** (after 3:30 PM price stabilization, roughly 5–10 minutes prior to final 3:40 PM close).\n  - **Fallback Window (If close reverts to 3:30 PM):** Enter between **03:15 PM and 03:20 PM** (specifically around **3:16 PM**).\n  - **Core Timing Principle:** Enter during the **last 10 minutes before market close** (e.g., 3:50–3:54 PM if market ever closes at 4:00 PM) so the entire session's intraday volatility has settled before deploying capital.\n\n## Target, Stop Loss & Net Credit/Debit Limits\n\n- **Target Profit:** **1.0% on deployed capital** (with an early **0.8% EOD same-day exit rule** detailed below).\n- **Stop Loss:** **1.0% on deployed capital**.\n- **Net Credit Ceiling:** **Maximum Credit = 0.5%** on deployed capital.\n- **Net Debit Ceiling:** **Maximum Debit = 0.3%** on deployed capital.\n  - A small upfront net debit (up to 0.3%) is acceptable when purchasing the inner/outer put hedges.\n\n![Target, Stop Loss, Credit/Debit Limits & 500-Point Strike Diagram](/assets/notes/raise-ratio/image-151.png)\n\n## Strike Selection Architecture & ATM Base Rounding Rule\n\n- **The 1:2:1 Put-Side Structure (PE Only):**\n  - Deployed strictly on the **Put (PE) side** using round **500-point Sensex strikes** to ensure deep liquidity and tight bid-ask spreads:\n    - **Leg 1 (Inner Buy):** Buy **1x** Put at **500 points OTM** from ATM base\n    - **Leg 2 (Main Sell):** Sell **2x** Puts at **1,000 points OTM** from ATM base (500 points below Leg 1)\n    - **Leg 3 (Outer Hedge Buy):** Buy **1x** Put at **2,000 points OTM** from ATM base (1,000 points below Leg 2)\n  - *Net Puts:* **`+1 - 2 + 1 = 0 Net Puts`** (fully defined tail risk).\n- **Why 500-Point Intervals & The 400-Point / Bracket Rounding Rule:**\n  - Because Sensex moves in large point increments and liquidity concentrates at **500-point multiples** (e.g., 55,000, 55,500, 56,000 or 73,500, 73,000, 72,000), avoid illiquid 100-point intermediate strikes unless needed, and never let the first buy leg drift too far away (e.g., 800–900 points OTM) just by rounding blindly.\n  - **Bracket Rounding Examples Shown in Lecture:**\n    - **Example A (Spot at 55,900 vs. 56,100):**\n      - If Spot = **55,900**, treat **55,500** or **56,000** cleanly so the first buy leg stays ~400–500 points below spot (e.g., **Buy 1x 55,500 PE**, **Sell 2x 55,000 PE**, **Buy 1x 54,000 PE**).\n      - If Spot = **56,100**, you cannot step only 400 points to a 500-multiple; jump to the nearest valid 500 bracket (**55,500 PE** as first buy, **55,000 PE** sell 2x, **54,000 PE** buy 1x).\n    - **Example B (Spot at 73,869.1 / ~73,900 on StockMock Slide):**\n      - If Spot is between **73,500 and 73,900**, treat **73,500 as the ATM base** (with 73,400–73,500 zone anchoring the calculation):\n        - **Buy 1 lot 73,000 PE** (500 pts below 73,500 ATM base; @ ₹282.2, Delta -0.28)\n        - **Sell 2 lots 72,500 PE** (1,000 pts below ATM base; @ ₹170.9, Delta +0.19)\n        - **Buy 1 lot 71,500 PE** (2,000 pts below ATM base; @ ₹60.5, Delta -0.08)\n      - If Spot moves up to **74,000**, shift the ATM base up to **74,000** (Buy 73,500 PE, Sell 2x 73,000 PE, Buy 72,000 PE).\n\n![ATM Base Rounding Logic on 73,500–74,000 Spot Bracket](/assets/notes/raise-ratio/image-200.png)\n\n## Payoff Profile, Breakevens & Margin\n\n- **Benchmark Payoff Metrics (1x Multiplier Example at Spot 73,869.1):**\n  - **Estimated Margin:** **₹77,917** per 1x set (Lot size: 20).\n  - **Net Credit / Debit:** **-₹18** (virtually zero debit, well within 0.3% max debit limit).\n  - **Max Profit (at 72,500 short strike on expiry):** **₹9,977 (12.8%)**.\n  - **Max Loss (capped below 71,500):** **-₹10,018 (-12.9%)** | R:R = 1:1 | POP = 15.97%.\n  - **Expiry Breakevens:** **72,001 (-2.5%) to 72,999 (-1.2%)**.\n- **Payoff Behavior Across Market Regimes:**\n  - **Flat or Bullish Market (Spot > 73,000):** Payoff line remains flat near zero (bounded by the small initial credit/debit up to 0.3%–0.5%).\n  - **Controlled Downside Drift (Into 72,000–73,000 Tent):** The T+0 blue curve lifts steadily into profit, hitting the **0.8%–1.0% target** long before expiry without needing to hold for the 12.8% expiry tent peak.\n  - **Sharp Crash:** Losses are strictly defined by the 2,000-pt OTM outer Put hedge and further protected by the mandatory exit rules below.\n\n![Clean 1:2:1 Sensex Put Ratio Payoff Graph on StockMock](/assets/notes/raise-ratio/image-210.png)\n\n## Mandatory Risk, Exit & Avoidance Rules\n\n- **Strict Strategy Rules (From Slide 3):**\n  1. **First Buying Leg Breach — Friday vs. Monday+ Rule:**\n     - If **Spot crosses the first buying leg (e.g., 73,000 PE) on Friday** AND the **MTM is negative**, **exit the trade immediately**.\n     - *Exception:* If Spot crosses the first buying leg on **Monday or any subsequent trading day**, **continue holding** the position until the predefined **1% Stop Loss** is hit (theta decay by Monday cushions the T+0 curve).\n  2. **Selling Leg Breach — Unconditional Exit Rule:**\n     - If **Spot crosses the selling leg (e.g., 72,500 PE)** at any point, **exit the trade immediately**, **regardless of current MTM** (whether the position is currently in profit or in loss). Do not wait or adjust.\n  3. **Market Holiday Filter:**\n     - **If there is any market holiday during the week, skip trading for the entire week.** Shortened weeks disrupt normal theta/volatility pricing and amplify overnight gap risk.\n  4. **Event & Election Avoidance Rule:**\n     - **Avoid taking the trade during any week containing a major market-moving event**, election result announcement, Union Budget, or heavyweight index constituent shocks.\n     - *Instructor rationale:* Small 1% weekly gains cannot absorb a sudden 5% gap-down event; skipping risky weeks is essential for long-term survival.\n\n![Mandatory Trading Rules & Stop-Loss Breach Triggers](/assets/notes/raise-ratio/image-245.png)\n\n  5. **The 0.8% Same-Day Exit Rule (No Overnight Greed):**\n     - **If the trade reaches a profit of 0.8% or more at any point, exit the position on the same day and do NOT carry it overnight.**\n     - *Instructor advice:* Never take unnecessary overnight gap risk just to squeeze out an extra 0.1% to 0.2% to reach the 1.0% ceiling. Lock in 0.8%+ and close cleanly.\n\n![The 0.8% Same-Day Profit Booking & Overnight Risk Rule](/assets/notes/raise-ratio/image-326.png)\n\n## Live StockMock Simulation Walkthrough (October 2026)\n\n- **Entry Setup (Thursday, 15 Oct 2026 at 15:32 — 7 DTE for 22 Oct Expiry):**\n  - **Sensex Spot:** **74,315.6** (Synthetic Fut: 74,045.5, India VIX: 14.03).\n  - **ATM Base Selected:** **74,000** (since 74,315.6 sits in the 74,000–74,400 zone).\n  - **Executed Legs (12x Multiplier / 20 Lot Size):**\n    - **Buy 12 Lots (240 Qty) 73,500 PE** @ **₹314.8** (Delta -0.34)\n    - **Sell 24 Lots (480 Qty) 73,000 PE** @ **₹196.3** (Delta +0.23)\n    - **Buy 12 Lots (240 Qty) 72,000 PE** @ **₹83.5** (Delta -0.10)\n  - **Capital & Debit Verification:**\n    - **Estimated Margin:** **₹9.52 Lakhs** (at 12x; single set = ₹79,313).\n    - **Net Debit:** **-₹1,368** (~**0.14%** of capital — comfortably below the **0.3% max debit** limit).\n    - **Max Profit:** ₹1.19 Lakhs (12.5%) | **Max Loss:** -₹1.22 Lakhs (-12.8%) | **Breakevens:** 72,506 (-3.0%) to 73,494 (-1.7%).\n\n![Live StockMock Simulation Entry: 15 Oct 2026 at 15:32 (12x Multiplier)](/assets/notes/raise-ratio/image-395.png)\n\n- **Simulation Outcome (Monday, 19 Oct 2026 at 15:12):**\n  - Over the weekend/Monday session, Sensex pulled back **-1,029 points (-1.4%)** to **Spot 73,820.8** (moving smoothly toward the 73,500 first buy leg).\n  - **MTM P&L:** **+₹10,201 (+1.1% on ₹9.1L margin)**.\n  - **Execution:** Exceeded both the **0.8% same-day exit** and **1.0% target** thresholds — position exited cleanly on Monday afternoon with zero adjustments required.\n\n![Live StockMock Simulation Target Hit: +1.1% (+₹10,201) on 19 Oct 2026](/assets/notes/raise-ratio/image-412.png)\n\n## Next Steps & Action Items\n\n- **Watch the Companion Backtest Video:** Review the dedicated Sensex Raise Ratio backtest report in the next session to examine multi-year drawdown stats and win-rate distribution.\n- **Hands-On Side-by-Side Simulation:** Open StockMock in a split screen alongside the backtest session and manually simulate each week yourself to practice checking:\n  1. **Holiday & Event calendar** before Thursday 3:30 PM entry.\n  2. **ATM base rounding** (keeping first Buy Put ~400–500 points below spot on a 500-multiple).\n  3. **0.3% max debit / 0.5% max credit** entry filter.\n  4. **Friday breach vs. Monday holding** and **0.8%+ same-day exit** discipline.\n"
    }
];

module.exports = async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    if (req.method !== 'GET') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    const cookies = parseCookies(req.headers.cookie);
    const userPhone = verifyToken(cookies.session_token || cookies.auth_token);
    const isAdmin = verifyAdminToken(cookies.admin_token);

    if (!userPhone && !isAdmin) {
        return res.status(401).json({ error: 'Unauthorized. Please login.' });
    }

    if (!isAdmin) {
        let adminOnlyMode = false;
        try {
            const aomRes = await queryKV(['GET', 'system:admin_only_mode']);
            adminOnlyMode = aomRes === 'true' || aomRes === '1';
        } catch (e) {}

        if (adminOnlyMode) {
            return res.status(503).json({
                error: 'System Under Maintenance',
                maintenance: true,
                adminOnlyMode: true,
                message: 'TTS Strategies is temporarily restricted to administrators.'
            });
        }
    }

    try {
        let notesData = null;
        const kvNotes = await queryKV(['GET', 'notes']);
        if (kvNotes) {
            try {
                notesData = JSON.parse(kvNotes);
            } catch (e) {
                console.error("Corrupted KV notes, falling back to seed:", e);
            }
        }

        if (!notesData || !Array.isArray(notesData) || notesData.length === 0) {
            notesData = SEED_NOTES;
            await queryKV(['SET', 'notes', JSON.stringify(SEED_NOTES)]);
        } else {
            let notesMerged = false;
            SEED_NOTES.forEach(sn => {
                if (!notesData.some(n => n && (n.id === sn.id || n.title === sn.title))) {
                    notesData.push(sn);
                    notesMerged = true;
                }
            });
            if (notesMerged) {
                try {
                    await queryKV(['SET', 'notes', JSON.stringify(notesData)]);
                } catch (e) {
                    console.error("Failed to save merged seed notes:", e);
                }
            }
        }

        // Role-based visibility: non-admins only see public notes
        const visibleNotes = isAdmin ? notesData : notesData.filter(n => !n.isAdminOnly);

        return res.status(200).json({
            success: true,
            notes: visibleNotes,
            isAdmin: isAdmin
        });
    } catch (error) {
        console.error("Failed to fetch notes:", error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};
