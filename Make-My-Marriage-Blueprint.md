# Make My Marriage | Implementation blueprint

**28 December 2026 · Revision 2 · Design review and Codex handoff**

The public homepage explains the product. Login identifies the person. Dashboard opens their own wedding, shows a matching invitation or helps them create a plan. Gati and Ranjana appear in fictional sample data only.

**Review the design.** Extract the project and open `design/Home.html`. Follow **Sign in** to `design/Login.html`. Use a fictional email and the code displayed by the simulator. The browser then opens `design/Dashboard.html`. A fresh direct visit to the dashboard in this design preview opens an isolated sample. The application must require a verified session for private data.

**First implementation milestone.** Two people sign in separately and share a wedding by invitation. A third person cannot read it, even with its record ID. Keep Google and email simulation inside development. The production service must verify each identity and authorize every protected action.

## Reading guide

| Chapter | Decision or deliverable |
| --- | --- |
| 1. Product requirements | Access rules, first release and later features |
| 2. Three-page experience | Screens, transitions, public example and empty states |
| 3. System design | Five modules, request handling and optional AWS integration |
| 4. Database design | Relationships, rules, worked example and field dictionary |
| 5. Proposed API contracts | Routes, safe responses and handling conflicts |
| 6. Delivery and acceptance | Implementation sequence and 15 scenarios |
| 7. First Codex task | Copyable request for the extracted project |

The numbered documents in `docs/` are the editable specifications. Earlier PRD, system design and AWS files remain in `docs/archive/` for context. This revision governs the sign-in flow and database changes. The HTML files are interactive prototypes. The backend and live integrations remain implementation work.

---

## 1. Product requirements

**Make My Marriage · Revision 2 · 28 December 2026**

A family can plan several Indian wedding ceremonies in one place. Each person knows which work belongs to them. Each household can give a different headcount for each invitation. The couple sees what is booked, what has been paid and what needs a decision.

### Decisions for implementation

- Anyone can start with Google or an email address. Account creation and sign-in share one entry point. A display name, a couple’s name and a role are never credentials.
- A verified account may have zero or one active wedding. A user may create a wedding or accept an invitation addressed to them. Membership grants access to a particular wedding.
- A guest can reply through a personal, event-scoped invitation without a planner account. A vendor has no automatic access.
- Keep three fixed wedding roles. The bride and groom have separate admin accounts. A planner’s role belongs to their membership.
- Gati and Ranjana, the wedding date of 19 February 2027, Udaipur and the example figures belong to the public demo. New accounts start with no wedding data.
- Use Next.js, one FastAPI application with five internal modules, and MongoDB. Start locally. Keep AWS integrations off by default.

**Proposed UX choices.** Email uses a six-digit sign-in code. New and returning users verify their email through the same form. Google means Sign in with Google. An authenticator app and a second factor are separate decisions. The prototype uses a ten-minute challenge, five attempts, a seven-day planner invitation and suggested dates for surrounding ceremonies. These are reviewable defaults. Live delivery and external identity verification are outside this offline design.

### People and access

| Person | Workspace | Boundaries |
| --- | --- | --- |
| New planner | Create a plan, review their own invitation, explore the public example | No wedding data until creation or acceptance |
| Creator, admin | All wedding planning, team and financial actions | Only this person can invite a second partner |
| Other partner, admin | Same dashboard, tasks, events, household list, invitations and budget | Cannot add a third admin |
| Organizer, manager | Assigned ceremonies, own tasks, relevant counts and catering handoffs | No money, private household list or team administration |
| Helper, member | Own tasks, dates and necessary event details | No other people’s tasks, aggregate guest list or budget |
| Guest | Their household’s invited ceremonies and allowed replies | No planner session or other household data |

### First-release backlog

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

### Product limits and later releases

First deliver a complete family planning loop. Later add household imports with duplicate review, shopping and buyer assignment, vendor discovery and multi-event assignments. A purchased item can create a single expense. Public wedding websites start private. Gallery upload, viewing links, documents and event-specific livestream links need separate access controls. Live channels and media storage are opt-in.

Families pay vendors directly. The product records what happened. It does not transfer money, book vendors or host live video. Measure success by asking three households to update an RSVP unaided, then ask the assigned organizer and couple to find the new count and cost.

---

## 2. Three-page experience

Open the HTML files together in the same folder. The public homepage, account entry and planner are separate documents. All other states below are panels, dialogs or tabs within those pages.

| File | App route | Entry and next step |
| --- | --- | --- |
| `design/Home.html` | `/` | Public value proposition and fictional demo. Both **Sign in** and **Start planning** open Login. **Explore demo** keeps the visitor on Home. |
| `design/Login.html` | `/login` | One entry for all planners. Google or email leads to verification. Success opens Dashboard. **Back to home** leaves without signing in. |
| `design/Dashboard.html` | `/dashboard` | Resolve account and membership before displaying data. A new user starts or joins a wedding. An existing member sees the appropriate workspace. |

#### Access flow

```mermaid
flowchart TD
    H["Home"] --> L["Login"]
    L --> E["Email code"]
    L --> G["Google"]
    E --> V{"Verified?"}
    G --> V
    V -->|No| R["Retry or change method"]
    R --> L
    V -->|Yes| M{"Active membership?"}
    M -->|Yes| D["Open authorized dashboard"]
    M -->|No| I{"Matching invitation?"}
    I -->|Yes| A["Review and accept"]
    I -->|No| C["Create or check invitations"]
    A --> D
    C -->|Create| D
```

#### Home

Keep the exact headline **Many celebrations. One shared plan.** and the lakeside illustration. Pin the hero, preview navigation and wedding title. Only the content below the name scrolls. Tabs remain reachable. Opening one returns its details to the first row. The public demo is isolated from account data.

#### Login

Keep the brand, warm ivory background, Udaipur landscape and a narrow centered form. Google is first, followed by a labeled email field and **Continue with email**. Never display the couple, a list of customer names or a role picker. Provide inline errors with keyboard focus, resend, change email and a clear route back. Resume a valid invitation after authentication. Keep registration implicit for a first verified account.

The HTML simulator displays a disposable example code and a Google success preview. It never contacts Google, emails anyone, asks for a provider password or validates a real identity. The Google option uses one shared fictional test identity in this browser. Exercise multiple independent identities with different fictional emails. The real app must replace both simulations.

#### Dashboard

- **No membership.** Offer Create a wedding, Join a wedding and an isolated sample. When an invitation matches, show the wedding, offered role, accept and decline. For expired or revoked invitations, show a recovery action. A different email reveals no private plan.
- **Setup.** Collect the two names, date, city and budget. Choose ceremonies. Suggested times and venues need confirmation. Save the creator’s membership atomically. Partner access begins only after an invitation is accepted.
- **Couple.** Pin the name, date, location, countdown and navigation. Overview leads to Events, Guests, Tasks and Budget. Use the bell for reminders and the account menu for the planning team or sign-out. The Add new menu gives direct access to frequent actions.
- **Events.** Open a ceremony for venue, time, headcount, tasks and a filtered guest list. Empty events start at zero.
- **Guests.** Filter by event and family. Show confirmed people, pending households and replies. A reply edit should identify the affected event and maximum. Expose forecasting and catering follow-up to the authorized role only.
- **Tasks.** Filter open, personal, completed or all. Selecting a task opens its owner, event, deadline and status. Return removed organizers’ unfinished work for reassignment.
- **Budget.** Distinguish the booked amount, paid amount, balance, forecast and payment history. Show a clear message when a payment would exceed the remaining balance.
- **Organizer or helper.** Open My work. Filter the data on the server. Only managers see necessary assigned-event headcounts. Helpers see their own work. Keep guest details, budget and team actions out of both responses.
- **Guest.** The personal RSVP experience is a separate later UI deliverable. It never goes through the couple login. The admin reply editor in this prototype only demonstrates the count changes.

#### Visual system

| Element | Direction |
| --- | --- |
| Surface and text | Ivory `#FAF9F3`, ink `#122F29`, green `#164E40`, muted `#566B63`, pale borders and restrained brass accents |
| Display type | Baskerville Old Face or Baskerville, then Palatino or Georgia. Use italic Georgia on short emphasis. |
| Interface type | Segoe UI Variable Text, Segoe UI or system sans-serif. Tabular figures for money and counts. |
| Identity | Interlocking green and brass mark and the existing Udaipur illustration. Avoid stock couples, floral ornaments and saturated wedding-card colours. |
| Responsive layout | Four summary cards on wider screens and two per row on phones. Stack the detail sections and preserve access to every tab. Compact the hero on short screens. |
| Accessibility | Visible labels, logical focus order, readable errors, reduced motion, adequate touch targets and text alongside colour cues. Check keyboard-only use, 200% zoom and narrow devices. |

#### Required application states

Show a loading state while resolving the current identity. Do not paint the last account’s data in the meantime. Handle slow, failed and cancelled sign-in, invalid or expired codes, blocked storage in the preview, failed invitations, revoked access, empty lists, missing records, conflicts, duplicate actions and failed saves. Retain form input where safe. On a stale edit, show the current values and ask for a fresh decision.

---

## 3. System design

**Implementation target.** Next.js App Router with a single FastAPI service and one MongoDB database. Organize the backend into five modules. Each module owns its writes. A dashboard query composes views from these modules. Do not create a sixth dashboard service.

```mermaid
flowchart TD
  P["Planner browser"] --> UI["Next.js"]
  H["Household link"] --> UI
  UI --> API["FastAPI"]
  API --> A["Users and access"]
  API --> W["Wedding planning"]
  API --> E["Events and tasks"]
  API --> X["Shopping and expenses"]
  API --> N["Notifications"]
  A --> DB[("MongoDB")]
  W --> DB
  E --> DB
  X --> DB
  N --> DB
```

| Owner | First-release collections | Later |
| --- | --- | --- |
| Users and access | `users`, `wedding_members`, `member_invitations` | Keep the role set fixed |
| Wedding planning | `weddings`, `guests`, `invitation_designs`, `public_links` | `photos`, `documents` |
| Events and tasks | `events`, `event_attendance`, `tasks` | Event-specific livestream settings |
| Shopping and expenses | `expenses` | `shopping_items`, `vendors`, `vendor_event_links` |
| Notifications | `notifications` | Optional channel adapters |

### Identity and access

1. Next.js gives the visitor the two sign-in options. FastAPI handles challenge issuance, provider verification, account resolution, sessions and membership checks. Offer passwordless email as the proposed alternative to Google.
2. For Google, use Google Identity Services and verify the ID token server-side with the maintained Google library. Check the expected client, issuer, expiry and request binding. Key the account by provider subject. When an invitation depends on an email, require proof of control of that address. Accept either a verified OTP or an authoritative Google identity for the same normalized address. Reject conflicting subjects. Never merge distinct user records.
3. For email, normalize consistently. Return the same start response for new and existing identities. Generate short-lived, single-use codes using a secure generator. Bind a challenge to the email and flow. Store protected verification material, throttle starts and attempts, invalidate on success and replace the earlier code on resend. Keep codes and personal tokens out of logs. A local fake mailbox may exist only in development. The production API never returns the code to the browser.
4. Only after verification, resolve or create an account. Rotate an opaque session identifier, use a server-side expiring session and a secure HttpOnly cookie with an appropriate SameSite policy. Use HTTPS in production, protect state changes against CSRF, avoid caching private responses and revoke the session on logout. The browser never chooses its principal, wedding or role.
5. Get the active membership and active wedding for every protected action, then authorize the requested record and scope. Missing membership opens onboarding. Sign-in alone reveals no wedding. A manager gets necessary events through active task assignments. A helper only gets their tasks and needed event facts. Admin-only values must be absent from other payloads.
6. Store a planner invitation with a normalized email, assigned role, creator, expiry, one-use token digest and state. Support a pending invitation inbox after verified sign-in. Recheck the verified address, active-wedding constraint, expiry and current status at acceptance. Only the creator invites a second admin. Guard concurrent acceptance, reinvitation and removal.
7. Guest invitations use separate purpose-bound, revocable personal links. Resolve household and wedding from the link. Never accept a caller-supplied household for this path. Allow public details only when explicitly published.

### Application flow and consistency

- Use a same-origin `/api` boundary from the web app to FastAPI. Keep Google credential verification and MongoDB connections on the server. Preserve the underlying five modules in a single deployment. Validate request DTOs, return role-specific response DTOs and document them with OpenAPI.
- Create a wedding and its creator membership atomically. Accept a planner invitation and activate its membership atomically. For multi-document transactions use a transaction-capable local replica set. If development uses a standalone database, implement and test recoverable writes and retries explicitly.
- Wedding planning owns household data. Events owns invitations per event and the RSVP mutation. The household module supplies household limits to the event module. Recalculate guest counts from active records, then derive the organizer’s follow-up. Notifications owns deduplication and read state. Expenses owns agreed costs and payment history.
- After a successful mutation return or reload the authorized view. Re-fetch on focus in the first implementation. On a conflicting change, fetch the current version. Do not silently apply stale input. Real-time sockets can wait.
- Exclude archived households, withdrawn invitations and cancelled events from current attendance totals. Preserve paid expenses and completed work. Archive a wedding by ending memberships and revoking live links.

### Local development and AWS

Use local MongoDB with fictional records. No public deployment or AWS account is required to review the design. Keep external adapters disabled unless explicitly configured. Google authentication is independent of where files are stored.

| Capability | Development | Optional integration |
| --- | --- | --- |
| Email login codes | Isolated development inbox | Amazon SES after sender and environment configuration |
| Invitations and reminders | In-app notices and local email, SMS or WhatsApp previews | SES email test to a verified inbox. Other channels stay simulated. |
| Documents and photos | Metadata fixtures only | Private S3 in Mumbai, `ap-south-1`. Save object keys and metadata in MongoDB. |
| Public sharing | Private by default | Publish selected facts only. Scope photo, album, RSVP and stream access separately. |

For future uploads, authorize identity or purpose-bound upload access in FastAPI. Generate a wedding-scoped object key and short-lived signed upload conditions. Proposed limit is 5 MiB per photo and a five-minute upload window. Verify the stored object before showing it. Receipts and contracts remain admin-only. Keep S3 Block Public Access enabled. The historical CloudFormation file is an optional reference. Running it can create billable resources.

### Design references

- [Google Identity Services verification](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token) and [button integration](https://developers.google.com/identity/gsi/web/guides/display-button)
- [OWASP authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html), [one-time codes](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html), [authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) and [session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [Next.js rewrites](https://nextjs.org/docs/app/api-reference/config/next-config-js/rewrites), [FastAPI cookies](https://fastapi.tiangolo.com/advanced/response-cookies/) and [PyMongo updates](https://www.mongodb.com/docs/languages/python/pymongo-driver/current/crud/update/)

---

## 4. Database design

Use the 12 first-release collections. Five later collections stay documented for expansion. The full field dictionary follows the invariants. `data/mongo-model.json` provides validator and index definitions. `data/seed.json` is human-readable fictional data for the design. `data/seed.ejson` preserves ObjectIds, dates and 64-bit money for a future importer. Empty arrays are intentional. Demo fixtures must never authorize production sign-in.

```mermaid
erDiagram
  USERS ||--o{ WEDDING_MEMBERS : joins
  WEDDINGS ||--o{ WEDDING_MEMBERS : includes
  WEDDINGS ||--o{ MEMBER_INVITATIONS : offers
  WEDDINGS ||--o{ EVENTS : schedules
  WEDDINGS ||--o{ GUESTS : invites
  EVENTS ||--o{ EVENT_ATTENDANCE : tracks
  GUESTS ||--o{ EVENT_ATTENDANCE : replies
  WEDDING_MEMBERS o|--o{ TASKS : owns
  EVENTS o|--o{ TASKS : scopes
  WEDDINGS ||--o{ EXPENSES : records
  EVENTS o|--o{ EXPENSES : scopes
```

### Identity and record rules

- An account exists independently of wedding membership. Keep a normalized unique email and an optional unique Google subject. Omit missing optional identifiers. Create email-account records only after verification. Keep authentication challenges and sessions in an expiring server-side store. This operational state is outside the 12 business collections.
- One active wedding per account. A unique wedding and user pair supports reactivation. Permit one pending second-partner invitation per wedding. The API separately checks the creator and the maximum of two active admins under concurrency.
- Every domain lookup and mutation includes its authorized wedding. Validate references to users through active membership. A task owner is a membership ID. Event creators and payment authors refer to user IDs.
- Calendar instants are UTC dates in MongoDB. Render them in the wedding time zone, initially `Asia/Kolkata`. Validate event ordering. Omit absent optional BSON fields instead of writing null into typed fields.
- One event and household pair per wedding. Pending and declined replies count as zero. A missing record means no invitation. Limit people by household composition and invitation capacity. Compare the current version, increment it once and treat identical retries as success.
- Confirmed people are the sum of adults and children in accepted active records for active households and events. Pending households are a separate count. A new catering total clears its reminder only when it matches what the organizer acknowledged.
- Use integer paise. Committed equals the sum of active agreed expenses. Paid equals the sum of their posted payments. Balance equals committed less paid. A negative uncommitted amount means overrun. Projected spend equals commitments plus estimates for events with no confirmed meal bill. Count a package spanning ceremonies only once.
- Embed up to 20 payments per practice expense. An atomic conditional append checks a unique payment ID within the bill, current version and sufficient balance. Return the existing result for a matching retry and reject the same ID with a different amount. One active meal bill per event replaces its forecast.

### Worked example

| Measure | Initial | Sharma reply changes | Catering bill confirmed |
| --- | ---: | ---: | ---: |
| Haldi guests | 42 | 43 | 43 |
| Wedding guests | 92 | 92 | 92 |
| Meal estimate included | ₹25,200 | ₹25,800 | ₹0 |
| Committed | ₹40,000 | ₹40,000 | ₹67,000 |
| Paid | ₹10,000 | ₹10,000 | ₹10,000 |
| Still due | ₹30,000 | ₹30,000 | ₹57,000 |
| Uncommitted from ₹5,00,000 | ₹4,60,000 | ₹4,60,000 | ₹4,33,000 |
| Projected | ₹65,200 | ₹65,800 | ₹67,000 |

The sample has 23 households and 34 event invitations. Forty other people are attending Haldi and 88 others are attending the wedding. The Sharma family’s Haldi reply changes from two adults to two adults and one child. Their wedding reply stays at four. Vikram’s last handoff was 42. A ₹27,000 catering bill replaces the estimate.

### Changes since the original schema

The current model adds the wedding city, a declined state for team invitations and a partial unique index for one pending partner invitation per wedding. Mark expired invitations before issuing replacements. Keep the active-admin limit in application transactions. Development fixtures use fictional identities. The Extended JSON file groups records by collection, so load each group separately in a development importer. Verify validators and indexes against MongoDB before using them in the application.

### Accounts, wedding and events

Every record has an _id of type ObjectId plus created_at and updated_at timestamps. All collections except users and weddings require wedding_id. A question mark marks an optional field.

Braces group embedded fields. Empty brackets indicate a list. Brackets with values show allowed choices. Store timestamps in UTC and display them in the wedding’s time zone, initially Asia/Kolkata.

#### `users` · First release

One login account per person. Normalize email before writing. Keep the Google subject as the stable identifier once Google sign-in is enabled.

**Fields**  
`email, name, google_id?, avatar_url?`

**Indexes and rules**  
Unique email. Unique google_id when present.

#### `wedding_members` · First release

One role for one account at a wedding. Reactivate the same record if the organizer returns.

**Fields**  
`user_id, role [admin, manager, member], status [active, removed], joined_at, removed_at?`

**Indexes and rules**  
Unique (wedding_id, user_id). Unique user_id for active memberships only. Read by (wedding_id, status, role). Reuse the membership if the same person returns.

#### `member_invitations` · First release

An offer to join the planning team. Verify the signed-in email and expiry before accepting.

**Fields**  
`email, role [admin, manager, member], token_hash, invited_by, expires_at, status [pending, accepted, declined, expired, revoked], accepted_by?, accepted_at?`

**Indexes and rules**  
Unique token_hash and one pending invitation per (wedding_id, email). Allow only one pending admin invitation per wedding. Verify email and expiry before acceptance.

#### `weddings` · First release

The wedding is the root. Its _id becomes the wedding_id for all records in the plan.

**Fields**  
`slug, couple {partner1_name, partner2_name}, created_by, wedding_date?, city?, timezone, budget_paise, currency [INR], status [active, archived], theme? {name, accent?}, settings {site_public}`

**Indexes and rules**  
Unique slug. Require city and date during new setup. They remain optional for older records. Start with site_public set to false. Use the wedding’s _id as the wedding_id on related records. The couple alone sees budget_paise.

#### `events` · First release

Create Haldi, Mehndi, Sangeet, Wedding and Reception with the couple’s chosen times and venues. Accept custom ceremonies.

**Fields**  
`name, event_type, date, end_date?, venue {name, address?, lat?, lng?}, description?, dress_code?, live_stream_url?, stream_enabled?, status [active, cancelled], created_by, meal_rate_paise?, last_shared_count?, catering_task_id?`

**Indexes and rules**  
Read by (wedding_id, status, date). The catering task belongs to the same event. The end must follow the start. Omit last_shared_count until the first handoff.

Use ObjectIds for references. External identifiers such as google_id, theme_id, payment_id, place_id and provider_id are strings. The fields created_by, invited_by, accepted_by, paid_by and uploaded_by refer to users.

Use boolean values for site_public and stream_enabled. Store coordinates and ratings as numbers. Use strings for names, labels and status values.

### Invitations, tasks and reminders

The guest record holds household capacity. Attendance records hold the people coming to each event. Use whole nonnegative numbers for counts and versions. Every invitation limit is positive.

#### `guests` · First release

One household, including a household of one. Do not force phone numbers or emails to be unique across relatives.

**Fields**  
`name, adults, children, phone?, email?, side [bride, groom, both, other], family_group?, relationship?, notes?, status [active, archived]`

**Indexes and rules**  
Read by (wedding_id, status, name) and (wedding_id, phone). Count at least one person. Relatives may share a phone or email.

#### `event_attendance` · First release

One invitation plus its current reply. A withdrawn invitation grants no access. Reuse the same record if reissued.

**Fields**  
`event_id, guest_id, invited_count, adults, children, rsvp_status [pending, accepted, declined], status [active, withdrawn], responded_at?, message?, version`

**Indexes and rules**  
Unique (wedding_id, event_id, guest_id). Count by (wedding_id, event_id, status, rsvp_status). Load an invitation by (wedding_id, guest_id, status).

#### `invitation_designs` · First release

Content and visual settings for a card. A public card must exclude contact details and private event data.

**Fields**  
`theme_id, title, content {greeting, note?}, asset_keys[], public_slug, status [draft, published]`

**Indexes and rules**  
Unique public_slug. Limit the card to ten S3 asset keys for the demo.

#### `public_links` · First release

A guest uses a single-purpose link. Require guest_id for RSVP, guest_id and design_id for a personal invitation, or event_id for gallery and photo_upload.

**Fields**  
`type [rsvp, invitation, gallery, photo_upload], token_hash, guest_id?, event_id?, design_id?, expires_at, status [active, revoked, expired]`

**Indexes and rules**  
Unique token_hash. Require guest_id for RSVP, guest_id and design_id for a personal card, or event_id for viewing or uploading photos. Reject unrelated scopes.

#### `tasks` · First release

One accountable organizer and due date per new task. assigned_to is a membership ID. Omitting event_id gives a wedding-wide task.

**Fields**  
`event_id?, title, description?, assigned_to?, due_date, priority [low, medium, high], status [todo, in_progress, completed, cancelled], created_by`

**Indexes and rules**  
assigned_to points to a wedding membership. Read by (wedding_id, assigned_to, status, due_date) or (wedding_id, status, due_date).

#### `notifications` · First release

One recipient and channel per logical message. Require exactly one of guest_id and member_id. Use a wedding membership for an in-app recipient.

**Fields**  
`kind, channel [in_app, email, sms, whatsapp], state [preview, visible, queued, submitted, failed, resolved], guest_id?, member_id?, event_id?, task_id?, dedupe_key, due_at, read_at?, provider_id?`

**Indexes and rules**  
Require one member_id or guest_id. Unique (wedding_id, dedupe_key) per recipient, channel and logical message. Read by (wedding_id, member_id, state, due_at).

An in-app reminder can be visible or resolved. Preview messages stay in preview. For optional live email, distinguish queued, submitted and failed. Submission alone does not confirm delivery.

### Expenses, suppliers and private files

Expenses belong to the first release. Add the other five collections later. Monetary values use 64-bit integer paise in INR. Store only private S3 keys and file metadata for uploads.

#### `expenses` · First release

One agreed cost with payments embedded. Each payment has a positive amount and a client-generated payment_id string that stays the same on retry.

**Fields**  
`name, category, event_id?, vendor_id?, shopping_item_id?, kind [standard, meal_bill], amount_paise, currency [INR], expense_date, receipt_document_id?, status [active, void], version, payments[] {payment_id, amount_paise, paid_at, paid_by}`

**Indexes and rules**  
One active meal_bill per (wedding_id, event_id). One active purchase per (wedding_id, shopping_item_id) when present. Unique payment_id within each bill. Cap payments at 20 for practice.

#### `shopping_items` · Later

Plan a purchase and assign a buyer. Record the actual cost in the linked expense once.

**Fields**  
`event_id?, name, category, quantity, estimated_paise?, buyer_user_id?, status [to_buy, partially_purchased, purchased, cancelled]`

**Indexes and rules**  
Read by (wedding_id, event_id, status) or (wedding_id, buyer_user_id, status). Record actual cost on the linked bill.

#### `vendors` · Later

A supplier saved for this wedding. A quotation is provisional. Calculate actual balances from linked expenses.

**Fields**  
`name, category, phone?, email?, website?, address? {line, city}, place_id?, rating?, quote_paise?, status [shortlisted, booked, completed, cancelled]`

**Indexes and rules**  
Read by (wedding_id, category). Derive balances from expenses using (wedding_id, vendor_id, status).

#### `vendor_event_links` · Later

One vendor assignment to one event. Removing one link leaves other assignments intact.

**Fields**  
`vendor_id, event_id, notes?, status [active, removed]`

**Indexes and rules**  
Unique (wedding_id, vendor_id, event_id). Read by (wedding_id, event_id, status).

#### `photos` · Later

One photo. Require exactly one uploader, either a user or an event-specific upload link. Start with private visibility.

**Fields**  
`event_id?, s3_key, mime_type, size_bytes, status [pending, ready, failed, deleted], uploaded_by_user_id?, upload_link_id?, visibility [private, shared], caption?`

**Indexes and rules**  
Unique s3_key. Require either an uploader or an upload link for this event. Read by (wedding_id, event_id, status, created_at descending).

#### `documents` · Later

Private metadata for an agreement, receipt, booking or bill. A receipt can be referenced from an expense.

**Fields**  
`event_id?, vendor_id?, name, document_type [contract, bill, receipt, booking, other], s3_key, mime_type, size_bytes, status [pending, ready, failed, deleted], uploaded_by`

**Indexes and rules**  
Unique s3_key. Read by (wedding_id, vendor_id, status) or (wedding_id, event_id, document_type). Financial documents are admin-only.

A supplier can serve several events through separate vendor links. Removing one link preserves the others. Require positive quantities and payment amounts. Only unpaid bills may be voided.

---

## 5. Proposed API contracts

Use `/api/v1` as the application prefix. These are implementation proposals for Codex. The visual prototype runs without HTTP services. Use response models that exclude protected fields before serialization. Do not expose raw MongoDB documents or accept role assertions from the browser.

| Method and path | Input or precondition | Result |
| --- | --- | --- |
| POST `/auth/email/start` | Email and optional pending-invitation context | Generic 202 response with opaque challenge reference, expiry and retry timing. Keep proof out of the response. |
| POST `/auth/email/verify` | Challenge reference and one-time code | Consume challenge, create or resolve user and issue session. Enforce attempt and time limits. |
| POST `/auth/google` | Google credential and server-bound flow context | Verify provider response and resolve stable subject. Reject conflicting identities. |
| GET `/me` | Session | Safe user profile, active membership summary or invitation state. Never expose another plan. |
| POST `/auth/logout` | Session and CSRF protection | Invalidate the session and clear the cookie. |
| POST `/weddings` | Verified account without an active wedding, partner names, date, place, time zone, selected events and budget in paise | Create wedding, first admin and default events. Return 201. |
| GET `/dashboard` | Verified account | Role-filtered current workspace. A verified account without a wedding gets the setup state. |
| GET or POST `/member-invitations` | List own incoming invitations or let an admin offer a role to an email | Return a safe pending summary. Enforce creator-only second-admin invitation. |
| POST `/member-invitations/{id}/accept` or `/decline` | Verified matching recipient and valid invitation | Atomically update status and membership where applicable. |
| POST `/member-invitations/{id}/revoke` | Admin | End access to a pending invitation. |
| DELETE `/members/{id}` | Authorized admin | Mark membership removed, list unfinished tasks for reassignment and preserve history. |
| GET or POST `/events` and PATCH `/events/{id}` | Read by scope. Admin writes date, venue, details and status. | Active, chronological events with appropriate summary fields. |
| GET or POST `/tasks` and PATCH `/tasks/{id}` | Admin assigns a member and deadline. Authorized owner updates status. | Return updated task and refreshed totals. |
| GET or POST `/households` and PATCH `/households/{id}` | Admin, household composition and selected invitations | Save one household with per-event attendance limits. Preserve other replies. |
| PUT `/attendance/{id}` | Admin, current version, reply, adults and children | Apply one event-specific correction and update totals. |
| GET `/guest/invitation` and PUT `/guest/attendance/{eventId}` | Restricted household-link context | Expose only that household and invited ceremonies. No planner session required. |
| POST `/events/{id}/handoff` | Authorized planner, exact count shared | Compare with current total. Return 409 if stale and keep the reminder open. |
| GET or POST `/expenses` | Admin, amount in paise, category and optional event | Return commitments and forecasts. A meal bill replaces that event’s estimate. |
| POST `/expenses/{id}/payments` | Admin, amount, payment ID and expected version | Append once within the balance. Return current bill on matching retry. |
| GET `/notifications` and POST `/campaigns/preview` | Authorized member or admin | Return scoped reminders or deduplicated preview recipients. No actual sends by default. |

### Example dashboard decisions

```json
{"state":"setup","invitations":[]}
```

```json
{"state":"ready","membership":{"role":"admin"},"summary":{"wedding_guests":92,"completed_tasks":8,"total_tasks":12,"balance_paise":3000000}}
```

```json
{"state":"ready","membership":{"role":"member"},"tasks":[],"assigned_events":[]}
```

These are minimal examples. The active membership is resolved server-side. An organizer payload can carry the headcounts it needs. A helper payload must omit all financial and household data.

### Error and retry behavior

| Status | Client action |
| --- | --- |
| 401 | Resume sign-in. Preserve a safe return path. |
| 403 or 404 | Remove unauthorized content and offer a safe route. Avoid revealing the existence of unrelated weddings. |
| 409 | Refresh current state. Preserve entered values for review. Do not retry a conflicting write automatically. |
| 422 | Show a specific field error and focus the relevant input. |
| 429 | Show when another attempt is allowed. |
| Temporary failure | Keep unsent form data. Reuse the original payment reference if retrying. |

Every mutating endpoint validates input and checks authority for that action. Sign-in requires no membership. Creating a wedding and accepting an invitation require a verified account. Operations on an existing plan require membership and record-level checks. Guest actions require the correct link scope. A read-only guest link never becomes a planner identity. Keep personal links out of analytics and logs.

---

## 6. Delivery and acceptance

### Suggested build order

1. **Routes and identity.** Implement the three Next.js routes with the supplied layout, reusable typography and responsive navigation. Add FastAPI account verification, logout and the current-account endpoint. Centralize access checks. Use a development mailbox and fake provider only in tests and development.
2. **First membership.** Create a wedding, invite a partner, review an invitation, accept it and return to the same plan from a different browser profile. Enforce one active wedding. Verify revocation and role-scoped reads.
3. **First dashboard.** Add current counts, tasks, dates, deadlines and balances through module-owned queries. Show initial loading, empty, denied, stale and failure states. Preserve the sticky title and navigation.
4. **One real guest workflow.** Add household invitations and an independent guest reply. Run the Haldi test end to end and confirm that the organizer sees the right follow-up.
5. **Costs and reminders.** Implement payments and meal-bill replacement. Add notification deduplication and local campaign previews. Evaluate optional integrations only after these checks pass.

### Tests to automate

| ID | Exercise | Expected result |
| --- | --- | --- |
| T01 | Open the product on desktop, tablet and a 320 px phone. Scroll over each panel. | Three distinct URLs. Header and navigation stay usable. New tabs start at the first row. |
| T02 | Sign in with a new address and then with a different address. | No named-person choices, no seeded membership, no data from the other account. |
| T03 | Enter an invalid, expired, replaced or already consumed code. Cancel Google sign-in. | No authenticated session. A retry is possible without revealing account existence. |
| T04 | Verify a returning Google identity and test a conflicting email from another provider. | Stable subject resolves the correct account. An unverified link never grants access. |
| T05 | A creator invites a partner. Another account attempts acceptance. Try a second wedding or a third admin. | Only the matching account succeeds. Concurrent requests cannot exceed the limits. |
| T06 | A manager and helper sign in separately. Inspect responses and try a foreign record ID. | No financial fields, unrelated households or other wedding records. Only authorized work is writable. |
| T07 | Remove an organizer with an open and a completed task. | Access ends immediately. Open work is unassigned. Completed work stays in history. |
| T08 | Add a welcome dinner and edit its venue. | No automatic bills or attendees. Other venues and guest counts stay unchanged. |
| T09 | Open the Sharmas’ personal invitation. Try a fourth Haldi guest, an uninvited event or a different household. | Only Haldi and Wedding are visible. All three invalid changes are rejected. |
| T10 | Update Haldi from two to three and retry the same reply. | Haldi 43, Wedding 92, meal estimate ₹25,800, one follow-up for Vikram. |
| T11 | Make two competing changes and try to confirm an older headcount. | Return 409 for the stale action. Acknowledging the current count resolves the reminder. |
| T12 | Retry a deposit, then pay ₹30,000.01 against a ₹30,000 balance. | Duplicate entry and excess are rejected or safely replayed. Balance stays correct. |
| T13 | Save a ₹27,000 meal bill against the example. | Committed and projected both equal ₹67,000. Still due is ₹57,000. |
| T14 | Preview a campaign twice for 1,000 eligible recipients. | Exactly 1,000 unique previews and zero sends. A pending-only reminder skips replies. |
| T15 | Sign out, press Back and reload. Archive a wedding. | Private data stays unavailable. Archived memberships no longer block a new wedding. |

### What is ready for review

The HTML pages simulate both sign-in methods, initial setup, partner and organizer invitations in one browser, role-specific workspaces, tasks, event counts, the Sharma example and budget recording. The sample and user-created plans use separate local state. These checks exercise UX behavior only.

The next implementation still needs provider credentials, real verification, trusted sessions, durable MongoDB writes, protected API responses, full multi-event household editing, external guest invitation pages and delivery integrations. The optional AWS template has not been deployed. Before real use, test the complete system with multiple clients and actual database constraints.

---

## 7. First Codex task

Copy the following request into Codex with the extracted Make-My-Marriage folder open.

> Read AGENTS.md, START-HERE.md and the current blueprint. Inspect the three separate design pages and their source. Treat the archived PRD and design as background. Implement the first end-to-end slice in this project using Next.js App Router, one FastAPI modular monolith and local MongoDB. Preserve the design assets and keep the original design folder as a reference.
>
> Build public Home, general Login and protected Dashboard routes. Support Google sign-in and passwordless email through configurable server-side identity adapters. Use local development test adapters until credentials are configured. No named profiles, hardcoded couple, fake production sessions or client-selected roles. A verified person without a membership may create a wedding or accept a matching invitation. An existing partner lands on the shared dashboard. Protect organizer and helper views. Keep the guest-link journey separate.
>
> First get two distinct test identities into one wedding and prove a third cannot access it. Seed the fictional wedding only in isolated development fixtures. Compute the dashboard summary from MongoDB. Include logout, revocation and denied states, backend tests and browser checks. Supply local setup instructions and an example environment file without secrets. Keep AWS and real message delivery disabled. Run the tests available to you and report specific gaps. Then use the ordered backlog and acceptance cases for the remaining slices.
