# Make My Marriage | Daily tracker

**Next task - AUTH-07** Test Continue with Google directly at http://localhost:3300/login using the existing OTP account. Confirm dashboard access. No linking or OTP prerequisite.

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

**Status key** - Done means the listed acceptance checks passed. Implemented means the code is in place and a live check remains. Blocked means the listed external setup is needed.
