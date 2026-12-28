# Product requirements

**Make My Marriage · Revision 2 · 28 December 2026**

A family can plan several Indian wedding ceremonies in one place. Each person knows which work belongs to them. Each household can give a different headcount for each invitation. The couple sees what is booked, what has been paid and what needs a decision.

## Decisions for implementation

- Anyone can start with Google or an email address. Account creation and sign-in share one entry point. A display name, a couple’s name and a role are never credentials.
- A verified account may have zero or one active wedding. A user may create a wedding or accept an invitation addressed to them. Membership grants access to a particular wedding.
- A guest can reply through a personal, event-scoped invitation without a planner account. A vendor has no automatic access.
- Keep three fixed wedding roles. The bride and groom have separate admin accounts. A planner’s role belongs to their membership.
- Gati and Ranjana, the wedding date of 19 February 2027, Udaipur and the example figures belong to the public demo. New accounts start with no wedding data.
- Use Next.js, one FastAPI application with five internal modules, and MongoDB. Start locally. Keep AWS integrations off by default.

**Proposed UX choices.** Email uses a six-digit sign-in code. New and returning users verify their email through the same form. Google means Sign in with Google. An authenticator app and a second factor are separate decisions. The prototype uses a ten-minute challenge, five attempts, a seven-day planner invitation and suggested dates for surrounding ceremonies. These are reviewable defaults. Live delivery and external identity verification are outside this offline design.

## People and access

| Person | Workspace | Boundaries |
| --- | --- | --- |
| New planner | Create a plan, review their own invitation, explore the public example | No wedding data until creation or acceptance |
| Creator, admin | All wedding planning, team and financial actions | Only this person can invite a second partner |
| Other partner, admin | Same dashboard, tasks, events, household list, invitations and budget | Cannot add a third admin |
| Organizer, manager | Assigned ceremonies, own tasks, relevant counts and catering handoffs | No money, private household list or team administration |
| Helper, member | Own tasks, dates and necessary event details | No other people’s tasks, aggregate guest list or budget |
| Guest | Their household’s invited ceremonies and allowed replies | No planner session or other household data |

## First-release backlog

| ID | User story | Acceptance criterion |
| --- | --- | --- |
| P01 | As a planner, I can sign in with email or Google. | First sign-in creates an identity. Returning users reach the correct wedding or onboarding. No named-person selector appears. |
| P02 | As a partner, I can start a wedding. | Store both names, date, time zone and INR budget. Choose suggested ceremonies. The creator becomes the first admin. Entering a partner’s name does not grant access. |
| P03 | As an admin, I can invite and remove planners. | A matching account accepts a pending, unexpired invitation. Removing a planner ends access immediately. Open tasks become unassigned. Completed history survives. |
| P04 | As a partner, I can plan Haldi, Mehndi, Sangeet, Wedding, Reception or a custom event. | Dates, time, venue and status belong to each event. A new event starts empty. Edits and cancellation leave unrelated events intact. |
| P05 | As a planner, I can coordinate responsibilities. | Several people can help on one event. Each new task has one active owner, a due date and an optional event. To do, In progress and Completed are user-facing states. |
| P06 | As an admin, I can record a family once. | Store adults and children. Link the same household to selected events with separate limits. A missing invitation grants no access. |
| P07 | As a household, I can use a personal digital invitation. | Show only the invited events. Support pending, accepted or declined replies and safe edits. A declined household can change its mind. |
| P08 | As an organizer, I can see a headcount change. | Compare confirmed people with the last shared count. Clear the follow-up only after the latest count is acknowledged. An estimate creates no payment. |
| P09 | As a partner, I can manage my budget. | See commitments, deposits, balance, remaining budget, projected spend and payment history. Reject overpayments, duplicate payment entries and stale conflicting edits. |
| P10 | As a partner, I can decide what needs action. | Upcoming ceremonies are chronological. Overdue and unassigned work are visible. Attendance and pending households are separate. Each summary opens its details. |
| P11 | As an admin, I can preview reminders. | In-app notices show relevant changes. Invitation previews are deduplicated. A reminder campaign includes only pending invited households. |
| P12 | As a member, I can sign out. | Server-side sessions end. Reloading or navigating back cannot expose a private plan. Revocation takes effect even while a session exists. |

## Product limits and later releases

First deliver a complete family planning loop. Later add household imports with duplicate review, shopping and buyer assignment, vendor discovery and multi-event assignments. A purchased item can create a single expense. Public wedding websites start private. Gallery upload, viewing links, documents and event-specific livestream links need separate access controls. Live channels and media storage are opt-in.

Families pay vendors directly. The product records what happened. It does not transfer money, book vendors or host live video. Measure success by asking three households to update an RSVP unaided, then ask the assigned organizer and couple to find the new count and cost.
