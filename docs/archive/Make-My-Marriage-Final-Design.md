# Make My Marriage

**Final design draft 1.0 · 28 December 2026 · Namaste AI, Season 2**

Product requirements, architecture and data design before the UI/UX review.

## Product and scope

A shared planner for Indian weddings. The couple can see who owns each task, how many people will attend each ceremony and how much they still owe.

> **The first end-to-end test**  
> The Sharmas change their Haldi reply from two people to three. The wedding count stays the same. Vikram sees that he needs to update the caterer. The couple sees the new estimate without recording a payment.

### What the first release covers

| Area | What the family can do |
| --- | --- |
| Set up the wedding | The couple signs in with separate accounts, chooses the events, invites relatives and assigns each task to one organizer. |
| Coordinate work | Plan tasks and deadlines for each ceremony or the whole wedding. Review upcoming events, overdue work and changes in headcount. |
| Invite households | Save each household once. Choose its events and attendance limits. Share a personal digital invitation and collect a separate reply for each event. |
| Track costs | Set an INR budget. Record agreed costs, deposits and balances. Keep estimates separate from booked expenses. |

### What can wait

Add guest import, shopping lists, supplier search and assignments, live message delivery, a public wedding page, private photos, documents and livestream links later. A public demo can use a separate, resettable fictional wedding.

Families pay suppliers directly. The planner records those costs. Vendor booking, fund transfers and video hosting stay outside the project.

## Who can do what

Amit has one user account. His membership gives him a role at this wedding. The couple can assign him the Haldi transport task while keeping the family budget private.

### Three planner roles and one guest experience

| Person | Allowed actions | Access boundary |
| --- | --- | --- |
| Admin · couple | Create the wedding, invite planners, edit events and the guest list, assign tasks, manage invitations and see all finances. | One active wedding per account. Only the creator can invite the second partner as an admin. |
| Manager · organizer | Coordinate tasks for assigned events. See event headcounts when needed and record a catering handoff. | Assigned events and work only. No budget access or member administration. |
| Member · helper | See and update personal tasks, their due dates and the event details needed to do the work. | No team-wide task management, private guest list or financial data. |
| Guest · household | Open a personal invitation without signing in. Reply separately to the ceremonies on the invitation. | The link limits access to one household and its invited events. A guest has no planner role. |

### A wedding with several organizers

1. **Create the plan**  
   One partner creates the wedding and invites the other with a separate account. Offer Haldi, Mehndi, Sangeet, Wedding and Reception. A custom event such as a welcome dinner starts with no invitations or bills.
2. **Give each task one owner**  
   Vikram confirms the Haldi menu, Neha approves the flowers and Arjun arranges pickups. Give every task a deadline. A task can belong to one event or to the whole wedding.
3. **Keep unfinished work visible**  
   Tasks move from To do to In progress to Completed. If an organizer leaves, remove access immediately, list their open tasks for reassignment and preserve completed work.

> **Simple access policy for the demo**  
> Use task assignments to determine event access. A vendor has no automatic login. Keep the three roles fixed and reserve financial data for the couple. These are the proposed defaults for the UI/UX review.

## One household, two invitations

The Sharmas have three adults and one child. The couple invites up to three of them to Haldi and four to the wedding. Sangeet stays off their invitation.

### What changes when one child joins Haldi

| Measure | Before the edit | After the edit |
| --- | --- | --- |
| Sharmas at Haldi | 2 adults | 2 adults and 1 child |
| Haldi attendance | 40 others + 2 = 42 | 40 others + 3 = 43 |
| Wedding attendance | 88 others + 4 = 92 | 88 others + 4 = 92 |
| Haldi forecast at ₹600 | 42 × ₹600 = ₹25,200 | 43 × ₹600 = ₹25,800 |
| Caterer follow-up | Vikram shared 42 | Vikram needs to share 43 |

### How a reply reaches the organizer

1. **The couple chooses events and limits**  
   Create one pending attendance record per invited event. A missing record means no invitation. Pending and declined replies both contribute zero, but only pending households need a reminder.
2. **The guest changes a reply**  
   The personal link identifies the household. FastAPI checks the wedding, event, invitation and limit. A fourth attendee is rejected. Declining keeps the invitation available for a later change.
3. **The dashboard shows the current count**  
   Replace the previous reply and count confirmed people again. Repeating the same reply leaves Haldi at 43. The wedding and Sangeet remain unchanged.
4. **Vikram confirms what he told the caterer**  
   Compare 43 with the last shared count of 42. Show one reminder. Recording 43 as shared clears it only if the total still matches. Before any handoff, show “No count shared yet”.

> **Practice data**  
> The example uses 23 fictional households and 34 attendance records. It changes the meal forecast by ₹600. It creates no bill or payment.

[Open the interactive Sharma example](https://chatgpt.com/space/page_7bbbff09013c8191b573b572be1877f4)

## What the couple needs to know

The couple needs to distinguish money already committed from money already paid. The same dashboard should help them decide which task, guest reply or payment needs attention next.

### A ₹40,000 photography booking

| Measure | Calculation | Result |
| --- | --- | --- |
| Budget | Amount the couple plans to spend | ₹5,00,000 |
| Committed | One agreed photography package | ₹40,000 |
| Paid | Deposit against that booking | ₹10,000 |
| Still due | ₹40,000 less ₹10,000 | ₹30,000 |
| Uncommitted | ₹5,00,000 less ₹40,000 | ₹4,60,000 |
| Projected spend | ₹40,000 plus the ₹25,800 Haldi forecast | ₹65,800 |

> **When the caterer confirms a ₹27,000 bill**  
> Replace the Haldi estimate in projected spend. The new committed and projected totals are both ₹67,000. With only the photography deposit paid, ₹57,000 is due. Count the catering bill once.

### Four questions for the dashboard

| Question | Data to show and action to take |
| --- | --- |
| What is next? | Show upcoming ceremonies by date, time and venue in the wedding’s time zone. Open the relevant event. |
| Who needs to act? | List overdue and unassigned tasks, owners and deadlines. A completed task leaves the open list. Reassign work if the owner leaves. |
| How many are coming? | Show confirmed people and pending households separately for each event. Compare confirmed people with the last catering handoff. |
| How much do we owe? | Show the couple the budget, commitments, paid amount, balance and forecast. Open a bill to see its payment history. |

Count a package covering several events once at wedding level. Show a negative available budget as an overrun. Keep quotes and unpurchased shopping estimates out of committed spending.

## Five modules, one FastAPI application

Use a modular monolith. Next.js serves planners and guests. FastAPI runs all five modules together and checks access. The modules share a single MongoDB database.

### Where each request goes

```mermaid
flowchart TD
    UI["Next.js"] -->|Requests| API["FastAPI • five modules"]
    API -->|Read and write| DB["MongoDB"]
    API -->|Default| Preview["Local previews"]
    API -->|Optional email| SES["Amazon SES"]
    API -->|Upload approval| UI
    UI -->|Approved upload| S3["Private S3 bucket"]
```

### Which module owns each collection

| Module | First release · 12 | Later · 5 |
| --- | --- | --- |
| Users and access | `users`, `wedding_members`, `member_invitations` | — |
| Wedding planning | `weddings`, `guests`, `invitation_designs`, `public_links` | `photos`, `documents` |
| Events and tasks | `events`, `event_attendance`, `tasks` | — |
| Shopping and expenses | `expenses` | `shopping_items`, `vendors`, `vendor_event_links` |
| Notifications | `notifications` | — |

Each module writes to its own collections. The dashboard reads current values from the modules. The first coding exercise uses six of the 12 first-release collections. The full model keeps all 16 reference collections and adds notifications.

Use local MongoDB for the practice build. MongoDB Atlas is a later hosting option. No database hosting provider has been selected for a live release.

## One record per household and event

Each wedding has its own events and guest list. An attendance record connects exactly one event to one household. The connection stores the invitation limit and the latest reply.

### Core relationships in MongoDB

```mermaid
erDiagram
    USERS ||--o{ WEDDING_MEMBERS : joins
    WEDDINGS ||--o{ WEDDING_MEMBERS : includes
    WEDDINGS ||--o{ EVENTS : holds
    WEDDINGS ||--o{ GUESTS : invites
    EVENTS ||--o{ EVENT_ATTENDANCE : receives
    GUESTS ||--o{ EVENT_ATTENDANCE : answers
```

Each arrow runs from one parent to potentially many records. A user may have past memberships but only one active wedding. The Sharma household has two invitation records because it was invited to two events.

### Rules to enforce on every write

| Rule | Where to enforce it |
| --- | --- |
| Wedding isolation | FastAPI resolves the wedding from an active membership or valid link. Check the wedding on every referenced record. Never trust a client-supplied wedding or household ID. |
| One reply per event | Require a unique combination of wedding_id, event_id and guest_id. Reject a total above the invitation limit or counts above the household’s adults or children. |
| Safe edits | Match the current version before replacing a reply or recording a payment. A retry with the same values returns the current result. A conflicting stale change must reload. |
| Money and payments | Store whole paise. Embed a short payment list on each expense. Check payment ID, version and remaining balance together before appending. Reject duplicate charges and overpayment. |
| Small versus growing data | Embed the couple, venue and settings. Keep tasks, RSVPs, members, vendors and media records separate. Compute dashboard totals from current records. |

For the Sharma edit, the guest submits Haldi, two adults, one child and the expected reply version. The server gets the wedding and household from the verified link and reads the limit of three from the invitation. A successful save returns the updated reply and version.

## Local practice and optional AWS services

Run Next.js, FastAPI and MongoDB locally with fictional data. Start with invitation previews and in-app reminders. The local exercise requires no cloud resources or real sends.

### When to connect each service

| Capability | Local practice | When enabled |
| --- | --- | --- |
| Planner sign-in | Use a development-only selector with fictional users. | Google sign-in for the couple and organizers before real use. Verify identity on the server. |
| Files | Use sample file metadata. Keep the gallery out of the first release. | Private S3 storage in Mumbai (ap-south-1). Save the key, type, size and upload status in MongoDB. |
| Notifications | In-app reminders and email, SMS and WhatsApp previews. | Optional Amazon SES email test with one verified inbox. Keep SMS and WhatsApp simulated. |
| Public access | Test with one fictional household. Keep the wedding page private. | Enable only chosen public details. Restrict livestream access to invited households for enabled events. |

### How a private photo upload works later

1. **Authorize a single upload**  
   FastAPI checks active membership or a dedicated upload link, chooses the object key and issues a temporary S3 form. The proposed photo limit is 5 MiB and the form lasts five minutes.
2. **Upload and verify**  
   The browser sends the file directly to S3. FastAPI verifies its key, type and size before marking it ready. Failed or pending files stay hidden. A gallery link can open only shared, ready photos.

### Access and cleanup rules

Keep a digest of each link token and check its purpose, expiry and revocation on every request. An RSVP link cannot upload photos. An upload QR cannot read the album. Keep receipts and contracts private.

Cancel events or archive households by status. Remove them from active counts and revoke affected links. Preserve agreed costs and paid bills. Archiving a wedding ends access and releases its memberships.

> **Cost control**  
> Keep AWS off by default. AWS can charge for S3 storage, S3 requests and SES email. Use a dedicated test bucket and clean up only the test objects you no longer need.

## How to tell whether the plan works

These checks define expected behaviour. The worked RSVP and deposit calculations were exercised in memory. The application, live database and AWS integrations still need implementation tests.

### First-release checks

| ID | Action | Expected result |
| --- | --- | --- |
| 01 | Invite a second partner, then try to join another wedding. | Each partner has a separate admin account. An account can have only one active wedding. |
| 02 | Remove Vikram while his catering task is open. | His access ends. His task needs reassignment. Neha keeps her own task. |
| 03 | Create and edit a welcome dinner. | The new event starts empty. Other venues, invitations and costs remain unchanged. |
| 04 | Open the Sharmas’ personal invitation. | Only Haldi and Wedding appear. No other household, private task or budget is visible. |
| 05 | Change Haldi from two to three, then save the same response again. | Haldi has 43 confirmed guests and Wedding has 92. One reminder is open for Vikram. |
| 06 | Try a fourth person, an uninvited event or another wedding’s ID. | Reject each request. The saved counts remain unchanged and no invitation is created. |
| 07 | Make competing changes from the same reply version. | One change succeeds. The conflicting edit reloads the latest reply before trying again. |
| 08 | Share 43 with the caterer and complete the task. | The reminder clears if the current count is 43. Completed work leaves the open list. |
| 09 | Retry the ₹10,000 deposit, then add ₹30,000.01 to the ₹40,000 bill. | The retry adds nothing. The overpayment fails and ₹30,000 remains due. |
| 10 | Record a ₹27,000 Haldi catering bill. | The ₹25,800 estimate drops out. Projected spending is ₹67,000 with photography. |
| 11 | Preview the same campaign twice for 1,000 distinct recipients. | Keep 1,000 unique previews and zero sends. A targeted reminder excludes replied households. |

### Later-release checks

Record one shopping purchase twice and confirm it produces one active bill. Remove a photographer from Haldi and confirm the wedding assignment survives. Revoke a gallery link and verify that access ends. A failed upload must leave the gallery unchanged.

## What to decide after the UI/UX lesson

Use the Sharma household, Vikram and the couple to review the same change from three perspectives. The layout, navigation, visual style and final API contracts remain open.

### Questions for the design review

| Journey | Decision to make |
| --- | --- |
| Couple | Which action comes first when there is an overdue task, a changed attendance count and a pending payment? How does the couple open the underlying record? |
| Organizer | How does Vikram find his work, see the new count, record the handoff and recover if the count changes during the call? |
| Household | Can a guest on a phone see only invited events, understand each limit, change one answer and recognize that it was saved? |
| Exceptions | What should a guest see for an expired link, a fourth Haldi attendee, a lost connection or a conflicting update? How can they retry safely? |

### Proposed implementation order

1. **Agree on the interactions and the API contract**  
   Sketch the three journeys and their empty, loading, success and error states. Confirm request fields, server-derived values, responses and access checks for the first workflow.
2. **Build the smallest working example locally**  
   Use users, weddings, wedding_members, events, guests and event_attendance. Seed a fictional couple and the 23 households. Prove the 42-to-43 change and the unchanged total of 92.
3. **Finish the first release, then add integrations**  
   Add member invitations, invitation designs, personal links, tasks, expenses and notifications. Verify Google sign-in before real use. Test AWS services separately when needed.

For the design review, try the invitation with three fictional households. Each should be able to change one reply without help. The organizer should then find the revised count and record it as shared.

### Design references

Namaste AI, Season 2. See Episode 02, “Let’s create the PRD”, Episode 04, “Summary of our Design”, and Episode 05, page 2, “Database Model Summary” and “Soft delete vs hard delete”. The household limits, catering reminder, payment rules and AWS choices are project decisions.

[E02 · PRD](https://drive.google.com/file/d/10Z-9FUy_e_p99e9xMkkYQVBiBoC6XCcm/view?usp=drivesdk) · [E04 · System design](https://drive.google.com/file/d/1nviwBliioBLetPG1Pqn1jPEu3aifiqJz/view?usp=drivesdk) · [E05 · Database and API design](https://drive.google.com/file/d/1Rlh32CuSX2agaIhhWEy9NQ6-w_UFlxuT/view?usp=drivesdk)

[Product requirements](https://chatgpt.com/library?file_id=libfile_fde3_f-cc35fb883a20819199da0aed62d5edc1_0476685648348191978a1849f0d2086d&account_id=personal) · [AWS design](https://chatgpt.com/library?file_id=libfile_fde3_f-bc3bafd9089881918583f0cf941836f6_0476685648348191978a1849f0d2086d&account_id=personal) · [Database reference v1.0](https://chatgpt.com/library?file_id=libfile_fde3_f-93c8411d1abc8191aac0482215cd6091_0476685648348191978a1849f0d2086d&account_id=personal) · [Editable database draft v1.1](https://chatgpt.com/space/page_7bbbff09013c8191b573b572be1877f4)

## Accounts, wedding and events

Every record has an _id of type ObjectId plus created_at and updated_at timestamps. All collections except users and weddings require wedding_id. A question mark marks an optional field.

Braces group embedded fields. Empty brackets indicate a list. Brackets with values show allowed choices. Store timestamps in UTC and display them in the wedding’s time zone, initially Asia/Kolkata.

### `users` · First release

One login account per person. Normalize email before writing. Keep the Google subject as the stable identifier once Google sign-in is enabled.

**Fields**  
`email, name, google_id?, avatar_url?`

**Indexes and rules**  
Unique email. Unique google_id when present.

### `wedding_members` · First release

One role for one account at a wedding. Reactivate the same record if the organizer returns.

**Fields**  
`user_id, role [admin, manager, member], status [active, removed], joined_at, removed_at?`

**Indexes and rules**  
Unique (wedding_id, user_id). Unique user_id for active memberships only. Read by (wedding_id, status, role). Reuse the membership if the same person returns.

### `member_invitations` · First release

An offer to join the planning team. Verify the signed-in email and expiry before accepting.

**Fields**  
`email, role [admin, manager, member], token_hash, invited_by, expires_at, status [pending, accepted, expired, revoked], accepted_by?, accepted_at?`

**Indexes and rules**  
Unique token_hash and one pending invitation per (wedding_id, email). Allow only one pending admin invitation per wedding. Verify email and expiry before acceptance.

### `weddings` · First release

The wedding is the root. Its _id becomes the wedding_id for all records in the plan.

**Fields**  
`slug, couple {partner1_name, partner2_name}, created_by, wedding_date?, timezone, budget_paise, currency [INR], status [active, archived], theme? {name, accent?}, settings {site_public}`

**Indexes and rules**  
Unique slug. Start with site_public set to false. Use the wedding’s _id as the wedding_id on related records. The couple alone sees budget_paise.

### `events` · First release

Create Haldi, Mehndi, Sangeet, Wedding and Reception with the couple’s chosen times and venues. Accept custom ceremonies.

**Fields**  
`name, event_type, date, end_date?, venue {name, address?, lat?, lng?}, description?, dress_code?, live_stream_url?, stream_enabled?, status [active, cancelled], created_by, meal_rate_paise?, last_shared_count?, catering_task_id?`

**Indexes and rules**  
Read by (wedding_id, status, date). The catering task belongs to the same event. The end must follow the start. Omit last_shared_count until the first handoff.

Use ObjectIds for references. External identifiers such as google_id, theme_id, payment_id, place_id and provider_id are strings. The fields created_by, invited_by, accepted_by, paid_by and uploaded_by refer to users.

Use boolean values for site_public and stream_enabled. Store coordinates and ratings as numbers. Use strings for names, labels and status values.

## Invitations, tasks and reminders

The guest record holds household capacity. Attendance records hold the people coming to each event. Use whole nonnegative numbers for counts and versions. Every invitation limit is positive.

### `guests` · First release

One household, including a household of one. Do not force phone numbers or emails to be unique across relatives.

**Fields**  
`name, adults, children, phone?, email?, side [bride, groom, both, other], family_group?, relationship?, notes?, status [active, archived]`

**Indexes and rules**  
Read by (wedding_id, status, name) and (wedding_id, phone). Count at least one person. Relatives may share a phone or email.

### `event_attendance` · First release

One invitation plus its current reply. A withdrawn invitation grants no access. Reuse the same record if reissued.

**Fields**  
`event_id, guest_id, invited_count, adults, children, rsvp_status [pending, accepted, declined], status [active, withdrawn], responded_at?, message?, version`

**Indexes and rules**  
Unique (wedding_id, event_id, guest_id). Count by (wedding_id, event_id, status, rsvp_status). Load an invitation by (wedding_id, guest_id, status).

### `invitation_designs` · First release

Content and visual settings for a card. A public card must exclude contact details and private event data.

**Fields**  
`theme_id, title, content {greeting, note?}, asset_keys[], public_slug, status [draft, published]`

**Indexes and rules**  
Unique public_slug. Limit the card to ten S3 asset keys for the demo.

### `public_links` · First release

A guest uses a single-purpose link. Require guest_id for RSVP, guest_id and design_id for a personal invitation, or event_id for gallery and photo_upload.

**Fields**  
`type [rsvp, invitation, gallery, photo_upload], token_hash, guest_id?, event_id?, design_id?, expires_at, status [active, revoked, expired]`

**Indexes and rules**  
Unique token_hash. Require guest_id for RSVP, guest_id and design_id for a personal card, or event_id for viewing or uploading photos. Reject unrelated scopes.

### `tasks` · First release

One accountable organizer and due date per new task. assigned_to is a membership ID. Omitting event_id gives a wedding-wide task.

**Fields**  
`event_id?, title, description?, assigned_to?, due_date, priority [low, medium, high], status [todo, in_progress, completed, cancelled], created_by`

**Indexes and rules**  
assigned_to points to a wedding membership. Read by (wedding_id, assigned_to, status, due_date) or (wedding_id, status, due_date).

### `notifications` · First release

One recipient and channel per logical message. Require exactly one of guest_id and member_id. Use a wedding membership for an in-app recipient.

**Fields**  
`kind, channel [in_app, email, sms, whatsapp], state [preview, visible, queued, submitted, failed, resolved], guest_id?, member_id?, event_id?, task_id?, dedupe_key, due_at, read_at?, provider_id?`

**Indexes and rules**  
Require one member_id or guest_id. Unique (wedding_id, dedupe_key) per recipient, channel and logical message. Read by (wedding_id, member_id, state, due_at).

An in-app reminder can be visible or resolved. Preview messages stay in preview. For optional live email, distinguish queued, submitted and failed. Submission alone does not confirm delivery.

## Expenses, suppliers and private files

Expenses belong to the first release. Add the other five collections later. Monetary values use 64-bit integer paise in INR. Store only private S3 keys and file metadata for uploads.

### `expenses` · First release

One agreed cost with payments embedded. Each payment has a positive amount and a client-generated payment_id string that stays the same on retry.

**Fields**  
`name, category, event_id?, vendor_id?, shopping_item_id?, kind [standard, meal_bill], amount_paise, currency [INR], expense_date, receipt_document_id?, status [active, void], version, payments[] {payment_id, amount_paise, paid_at, paid_by}`

**Indexes and rules**  
One active meal_bill per (wedding_id, event_id). One active purchase per (wedding_id, shopping_item_id) when present. Unique payment_id within each bill. Cap payments at 20 for practice.

### `shopping_items` · Later

Plan a purchase and assign a buyer. Record the actual cost in the linked expense once.

**Fields**  
`event_id?, name, category, quantity, estimated_paise?, buyer_user_id?, status [to_buy, partially_purchased, purchased, cancelled]`

**Indexes and rules**  
Read by (wedding_id, event_id, status) or (wedding_id, buyer_user_id, status). Record actual cost on the linked bill.

### `vendors` · Later

A supplier saved for this wedding. A quotation is provisional. Calculate actual balances from linked expenses.

**Fields**  
`name, category, phone?, email?, website?, address? {line, city}, place_id?, rating?, quote_paise?, status [shortlisted, booked, completed, cancelled]`

**Indexes and rules**  
Read by (wedding_id, category). Derive balances from expenses using (wedding_id, vendor_id, status).

### `vendor_event_links` · Later

One vendor assignment to one event. Removing one link leaves other assignments intact.

**Fields**  
`vendor_id, event_id, notes?, status [active, removed]`

**Indexes and rules**  
Unique (wedding_id, vendor_id, event_id). Read by (wedding_id, event_id, status).

### `photos` · Later

One photo. Require exactly one uploader, either a user or an event-specific upload link. Start with private visibility.

**Fields**  
`event_id?, s3_key, mime_type, size_bytes, status [pending, ready, failed, deleted], uploaded_by_user_id?, upload_link_id?, visibility [private, shared], caption?`

**Indexes and rules**  
Unique s3_key. Require either an uploader or an upload link for this event. Read by (wedding_id, event_id, status, created_at descending).

### `documents` · Later

Private metadata for an agreement, receipt, booking or bill. A receipt can be referenced from an expense.

**Fields**  
`event_id?, vendor_id?, name, document_type [contract, bill, receipt, booking, other], s3_key, mime_type, size_bytes, status [pending, ready, failed, deleted], uploaded_by`

**Indexes and rules**  
Unique s3_key. Read by (wedding_id, vendor_id, status) or (wedding_id, event_id, document_type). Financial documents are admin-only.

A supplier can serve several events through separate vendor links. Removing one link preserves the others. Require positive quantities and payment amounts. Only unpaid bills may be voided.
