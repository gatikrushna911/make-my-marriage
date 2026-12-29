# Make My Marriage | Daily tracker

**Development paused at the vendor management checkpoint.** Shopping and the remaining roadmap are deferred until requested.

**Pending verification - AUTH-07** Test Continue with Google directly at http://localhost:3300/login using the existing OTP account. Confirm dashboard access. No linking or OTP prerequisite.

Update this sheet on each workday in India time. Keep completed rows and append daily notes. A blocked provider check should not hold up independent work.

## Feature 01 · Authentication

| ID | Deliverable | Status | Last update | Evidence or remaining action |
| --- | --- | --- | --- | --- |
| AUTH-01 | User schema and migration | Done | 2026-12-29 | Applied the additive validator on Atlas and verified expiry indexes. |
| AUTH-02 | SES sandbox in Mumbai | Done | 2026-12-29 | Operator confirmed sandbox, CLI delivery and restricted IAM role. Python STS confirmed the execution role. |
| AUTH-03 | SES delivery adapter | Done | 2026-12-29 | User confirmed live Gmail OTP sign-in and arrival at dashboard onboarding. |
| AUTH-04 | Branded OTP email | Implemented | 2026-12-29 | Live OTP worked. Email layout has not been reviewed separately. |
| AUTH-05 | OTP limits and daily cap | Done | 2026-12-29 | Tested 5 per address and 30 per IP hourly, 100 per India day, cooldown and one-time use. |
| AUTH-06 | Google client configuration | Done | 2026-12-29 | Configured in ignored .env. Google button loads on localhost:3300. Google rejected 127.0.0.1:3300 as an unauthorized origin. |
| AUTH-07 | Google sign-in | Implemented | 2026-12-29 | Live button verified. User selection, token verification and dashboard return pending. |
| AUTH-08 | Default display name | Done | 2026-12-29 | Tests cover Google name and email prefix. |
| AUTH-09 | Direct sign-in with either method | Done | 2026-12-29 | Removed manual linking and confirmation. Both sign-in orders passed with simulated providers. |
| AUTH-10 | Seven-day sessions and logout everywhere | Done | 2026-12-29 | Seven-day sessions, expiry, disabled users and revocation across devices passed. |
| AUTH-11 | Editable profile | Done | 2026-12-29 | Display name edit and persistence passed in Edge and API tests. |
| AUTH-12 | Login and account screens | Done | 2026-12-29 | Resend countdown, profile and sign-out checked in Edge. Live provider UI checks remain with AUTH-02 and AUTH-06. |
| AUTH-13 | Automated verification | Done | 2026-12-29 | 33 backend tests, Next.js build and Edge checks passed. |
| AUTH-14 | Setup and API guide | Done | 2026-12-29 | [Authentication guide](07-Authentication.md) and [README](../README.md). |

## Roadmap

| Phase | Feature | Status | Next review |
| --- | --- | --- | --- |
| 01 | Authentication | In progress | See task list |
| 02 | Wedding onboarding | Scaffold | Review creation and suggested dates |
| 03 | Planning team | Scaffold | Review permissions and invitations |
| 04 | Events | Planned | Create, edit and cancel |
| 05 | Tasks | Planned | Assignment and status changes |
| 06 | Households | Planned | Per-event invitations |
| 07 | Guest RSVP | Planned | Personal links and separate counts |
| 08 | Budget | Planned | Commitments and payments |
| 09 | Dashboard | Scaffold | Live summaries and drill-downs |
| 10 | Notifications | Planned | Reminders and handoffs |
| 11 | Shopping and vendors | Later | Confirm scope |
| 12 | Media and wedding site | Later | Confirm privacy controls |

## Daily log

| Date (IST) | Work | Checks and outcome | Follow-up |
| --- | --- | --- | --- |
| 2026-12-28 | Scaffold and Atlas setup | Build, six backend tests and browser flows passed before the Atlas switch. Verified Atlas indexes and transactional reads after switching. | Local MongoDB removed. |
| 2026-12-29 | Created tracker and resume instructions | Reviewed the existing identity module. | Begin AUTH-01. |
| 2026-12-29 | Applied user validator and expiry indexes. Added SES adapter, OTP caps, profiles, session controls and explicit linking. | 11 backend tests, browser checks, strict build and lint passed. Real providers were not used. No sample records in the app database. | AUTH-02 and AUTH-06 need external configuration. Keep the mailbox active until ready. |
| 2026-12-29 | Extracted reusable SES v2 submission, installed the browser-login dependency and updated OTP failure handling. | Python STS role confirmed. 21 offline tests and lint passed. Atlas TLS failed on all three nodes. No live email sent or tracking requested. | Check Atlas access, rerun integration suite and request one-send approval. |
| 2026-12-29 | Extended checks/app.mjs with returning planner verification. | Three accounts in isolated Atlas, no duplicates. Sign-out denied access, second OTP reopened the same wedding and reload preserved it. 32 backend tests passed. | Live Gmail OTP pending approval. |
| 2026-12-29 | Fixed missing login field on localhost. Both development hostnames work, and email survives Google startup failure. | Edge OTP login and return passed. Other origins and ports rejected. | Live SES still requires approval. |
| 2026-12-29 | Switched the API to Mumbai SES for manual testing. | Verified STS role, Atlas ping and email enabled with mailbox off. No tracking configuration passed. No email sent during setup. | Await user confirmation of delivery. |
| 2026-12-29 | Live SES OTP sign-in confirmed by user. | Dashboard showed Create a wedding and Join a wedding. | Next up is Google Sign-In. |
| 2026-12-29 | Enabled real Google client and restarted API. | Edge loaded Google login and linking buttons on localhost. Email remains enabled. No account selected or OTP sent. | Test live linking on localhost. |
| 2026-12-29 | Replaced manual linking with two direct sign-in options. | Same verified address retained profile and wedding across methods. Conflicting Google subject rejected. | Await live Google sign-in confirmation. |
| 2026-12-29 | Prepared the authentication and planner scaffold checkpoint on dev. | Credentials excluded. | Confirm live Google sign-in, then review wedding onboarding. |
| 2026-12-29 | Home checks the session. Dashboard profile stays open after save. Global sign-out requires confirmation. | Build and isolated browser suite passed including logo, reload, dashboard return and name persistence. | Confirm live Google sign-in. |
| 2026-12-29 | Added page transitions, branded loading placeholders and direct profile loading. | Production build passed. Edge desktop and mobile with simulated 850 ms API latency passed Home, profile, dashboard, browser Back and logo navigation. | Confirm live Google sign-in. |
| 2026-12-29 | Wedding dashboard overview implemented with upcoming ceremonies, priority tasks, RSVP counts, budget outlook, team and planning reminders. | Production build, checks/dashboard.mjs at four widths and isolated Atlas checks/app.mjs passed. | Review dashboard, then plan event editing. Live Google check remains open. |
| 2026-12-29 | Event management implemented for partners. Add, edit, reschedule and cancel ceremonies. Main Wedding date syncs to the banner. | Build, four dashboard widths and isolated Atlas browser tests passed including stale edit protection and reload. | Review Events, then plan guest management. |
| 2026-12-29 | Guest management and RSVP implemented. Household editor, event limits, private 30-day links, revocation, mobile replies and partner corrections. | Build, dashboard widths, isolated Atlas browser suite and test_household_scope_and_forecast passed. | Review Guests locally. Public deployment needed for external guests. Live Google confirmation pending. |
| 2026-12-29 | Task management implemented. Partner assignments, priorities, IST deadlines, ceremony filters, owner status updates and reassignment. | Production build, four dashboard widths, five isolated API checks and full Atlas browser flow passed, including removal and completion history. | Review Tasks, then plan expenses. Live Google confirmation pending. |
| 2026-12-29 | Partner budget editing, event expenses, meal rates, payment history, unpaid voids and overrun indicators implemented. | Build, four dashboard widths, five focused Atlas tests and browser flow passed, including retry, overpayment and forecast replacement. | Review Budget. Live Google confirmation still pending. |
| 2026-12-29 | In-app reminders for ceremonies, tasks, pending RSVPs, outstanding payments and budget overruns. Personal read receipts and pending household preview. No reminder sends. | Production build, four responsive widths, four focused API tests and isolated Atlas browser suite passed. | Review the bell and Guests preview. Live Google confirmation pending. |
| 2026-12-29 | Vendor management implemented. Partner-only contacts, quote comparison, booking status, multi-ceremony assignments and linked expenses with payment history. | Build, four responsive widths, five focused Atlas tests and full mobile browser flow passed. | Review Vendors. Live Google confirmation pending. |
| 2026-12-29 | Paused new feature development after reviewing the shopping PRD. | Shopping is documented only. Existing planner work is ready for the dev checkpoint. | Await direction before starting deferred work. |

## Deferred roadmap

- Shopping and purchases. Plan items, quantities and estimates, assign buyers, track partial purchases and link each purchase to one expense. Define buyer permissions and API contracts before implementation.
- Catering headcount handoff, household imports with duplicate review and vendor discovery.
- Invitation designs, public wedding site, gallery sharing, documents and receipts, and livestream integration.

**Status key** - Done means the listed acceptance checks passed. Implemented means the code is in place and a live check remains. Blocked means the listed external setup is needed.
