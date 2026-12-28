# Database design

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

## Identity and record rules

- An account exists independently of wedding membership. Keep a normalized unique email and an optional unique Google subject. Omit missing optional identifiers. Create email-account records only after verification. Keep authentication challenges and sessions in an expiring server-side store. This operational state is outside the 12 business collections.
- One active wedding per account. A unique wedding and user pair supports reactivation. Permit one pending second-partner invitation per wedding. The API separately checks the creator and the maximum of two active admins under concurrency.
- Every domain lookup and mutation includes its authorized wedding. Validate references to users through active membership. A task owner is a membership ID. Event creators and payment authors refer to user IDs.
- Calendar instants are UTC dates in MongoDB. Render them in the wedding time zone, initially `Asia/Kolkata`. Validate event ordering. Omit absent optional BSON fields instead of writing null into typed fields.
- One event and household pair per wedding. Pending and declined replies count as zero. A missing record means no invitation. Limit people by household composition and invitation capacity. Compare the current version, increment it once and treat identical retries as success.
- Confirmed people are the sum of adults and children in accepted active records for active households and events. Pending households are a separate count. A new catering total clears its reminder only when it matches what the organizer acknowledged.
- Use integer paise. Committed equals the sum of active agreed expenses. Paid equals the sum of their posted payments. Balance equals committed less paid. A negative uncommitted amount means overrun. Projected spend equals commitments plus estimates for events with no confirmed meal bill. Count a package spanning ceremonies only once.
- Embed up to 20 payments per practice expense. An atomic conditional append checks a unique payment ID within the bill, current version and sufficient balance. Return the existing result for a matching retry and reject the same ID with a different amount. One active meal bill per event replaces its forecast.

## Worked example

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

## Changes since the original schema

The current model adds the wedding city, a declined state for team invitations and a partial unique index for one pending partner invitation per wedding. Mark expired invitations before issuing replacements. Keep the active-admin limit in application transactions. Development fixtures use fictional identities. The Extended JSON file groups records by collection, so load each group separately in a development importer. Verify validators and indexes against MongoDB before using them in the application.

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
`email, role [admin, manager, member], token_hash, invited_by, expires_at, status [pending, accepted, declined, expired, revoked], accepted_by?, accepted_at?`

**Indexes and rules**  
Unique token_hash and one pending invitation per (wedding_id, email). Allow only one pending admin invitation per wedding. Verify email and expiry before acceptance.

### `weddings` · First release

The wedding is the root. Its _id becomes the wedding_id for all records in the plan.

**Fields**  
`slug, couple {partner1_name, partner2_name}, created_by, wedding_date?, city?, timezone, budget_paise, currency [INR], status [active, archived], theme? {name, accent?}, settings {site_public}`

**Indexes and rules**  
Unique slug. Require city and date during new setup. They remain optional for older records. Start with site_public set to false. Use the wedding’s _id as the wedding_id on related records. The couple alone sees budget_paise.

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
