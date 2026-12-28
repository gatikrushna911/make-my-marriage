# Make My Marriage

**Design handoff · 28 December 2026**

Anyone can sign in. People see a private wedding only after creating it or accepting a matching invitation. Gati and Ranjana are the couple in the fictional example. A wedding name plays no part in authentication.

## Review the three pages

1. Extract the entire ZIP. Open `design/Home.html` in Chrome or Edge. Keep the three HTML files together. Scroll inside the example, try the fixed tabs and choose **Sign in**.
2. On `design/Login.html` use a fictional address such as `priya@example.com`. Enter the six-digit preview code shown on screen. Google opens a separate simulation and uses one fictional test identity.
3. On `design/Dashboard.html` create a wedding for Priya and Dev. Enter your own sample date, city and budget. Choose ceremonies. Use the account menu and **Planning team** to invite `dev@example.com` as the partner.
4. Sign out. In the same browser profile and the same extracted folder, sign in as `someone@example.com`. The private plan should be absent. Sign out, use `dev@example.com`, accept the invitation and add a household. Sign back in as Priya to see the change.
5. To see the populated example, open Dashboard directly in a fresh browser session or choose the sample in setup. Edit the Sharma family's Haldi reply to add one child. Haldi moves from 42 to 43 and the Wedding count stays at 92.

The preview simulates identity and saves changes in browser storage. Use fictional details only. It sends no email, contacts no provider and does not sync across devices. If file previews or local storage are blocked, run `python -m http.server 8080 --bind 127.0.0.1 --directory design` from the extracted project and open [Home](http://127.0.0.1:8080/Home.html). Use the same address for the entire walkthrough.

## Start implementation in Codex

Open the extracted `Make-My-Marriage` folder as the project. Read `AGENTS.md` and paste the request in `CODEX-PROMPT.md` into Codex. The first milestone is two separate identities sharing one wedding while a third account cannot read it. Use a local test environment. Leave real delivery, Google credentials and cloud resources disabled until configured.

| File or directory | What it contains |
| --- | --- |
| `Make-My-Marriage-Blueprint.md` | The current requirements, designs, contracts, test plan and opening prompt in one document |
| `docs/01-PRD.md` and `docs/02-UX.md` | Product decisions, proposed choices, user journeys and design details |
| `docs/03-System-Design.md` and `docs/04-Database.md` | Five modules, access checks, optional AWS services, relationships, fields and invariants |
| `docs/05-API.md` and `docs/06-Delivery-and-tests.md` | Proposed endpoints, ordered implementation plan and 15 acceptance scenarios |
| `design/source/` | Editable HTML, CSS, JavaScript, illustration and mark |
| `data/` | Current MongoDB validator and index plan, fictional JSON and typed Extended JSON |
| `checks/` | Automated browser interactions and offline fixture checks |
| `docs/archive/` | Earlier PRD, final design, AWS notes and optional S3 template. These remain historical references. |

Use the numbered specifications for current decisions. The blueprint is a combined reading copy. In particular, replace any earlier demo identity shortcuts with verified accounts. The one-time email code is a proposed UX choice. The three pages are design references. Building the server, database integration and real authentication is the next step.

## Repeat the checks

From this folder, use Node.js for the design build and Python 3 for the fixture check. Neither step requires a running database. The optional browser tests require Playwright and Chromium.

```sh
node design/build.cjs
python checks/prepare-data.py
npm install --no-save playwright
npx playwright install chromium
node checks/browser.cjs
```

The browser script checks 1366 × 768, 390 × 844 and 320 × 568. To use an existing Chrome installation, set `MMM_CHROME` to its executable path. The fixture check regenerates `data/mongo-model.json` and `data/seed.ejson` from the archived validator plan and `data/seed.json`. It checks structure, key references and totals offline. It does not run MongoDB validators or prove server access control.
