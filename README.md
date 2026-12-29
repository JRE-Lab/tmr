# TMR

TMR ranks homes by how likely the owner is to sell, and shows the reasons behind every score.

![TMR dashboard with one home open, showing which signals added points to its score](docs/images/lead-detail.png)

*Real screenshot with the built-in sample data. The people and homes are made up.*

## Why it matters

Real-estate agents often work from long lists with no idea who to call first. TMR gives them a short, ordered list and explains each entry, so the agent can judge whether it makes sense.

## How it works

1. **Load** property records. The sample data has 300 homes around Reno, Nevada.
2. **Find signals**, such as unpaid taxes, an expired listing or an owner who lives out of state.
3. **Score** each home twice: once for a normal sale, and once for creative financing, such as taking over a low-rate loan.
4. **Rank and explain.** Every point traces back to a named signal.
5. **Record what happened**, so the scores can later be checked against real results.

**The AI never sets a number.** Scores and deal maths are plain, tested code. A language model only writes the text around them, and TMR works without one.

It also filters out phone numbers marked do-not-contact, and rejects written text that uses terms on a fair-housing block list. Neither replaces a human or legal review.

| Folder | What is in it |
|---|---|
| `src/data` | Property, listing and county record connectors |
| `src/signals`, `src/scoring` | Signals and scores |
| `src/deal`, `src/loan` | Deal and loan maths |
| `src/server`, `web` | API and React dashboard |

## Setup

You need Node.js 20.19 or newer. No accounts or keys are needed for the sample data.

```bash
git clone https://github.com/JRE-Lab/tmr.git
cd tmr
npm install
npm --prefix web install
npm --prefix web run build
npm run serve
```

Open http://localhost:3020.

Sign-in is off by default, so the app only accepts connections from your own computer. Set up sign-in using `.env.example` before you let anyone else reach it.

## Status

- **Working and tested:** the full path from sample data to dashboard, deal maths and sign-in.
- **Not proven:** the signal weights were set by hand. They have not been checked against real sales, so the scores are not a measured prediction.
- **Not finished:** the live county-records search is a draft, and live data needs a paid provider account.
- **Not tested for this release:** live data, AI-written text and Docker.

## Tests

```bash
npm run typecheck
npm test
```

There are 300 tests.

## How it was built

I designed, directed and tested this project, and built it with AI coding tools.

## License

No open-source license. All rights reserved. You are welcome to read the code.
