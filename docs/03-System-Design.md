# System design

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

## Identity and access

1. Next.js gives the visitor the two sign-in options. FastAPI handles challenge issuance, provider verification, account resolution, sessions and membership checks. Offer passwordless email as the proposed alternative to Google.
2. For Google, use Google Identity Services and verify the ID token server-side with the maintained Google library. Check the expected client, issuer, expiry and request binding. Key the account by provider subject. When an invitation depends on an email, require proof of control of that address. Accept either a verified OTP or an authoritative Google identity for the same normalized address. Reject conflicting subjects. Never merge distinct user records.
3. For email, normalize consistently. Return the same start response for new and existing identities. Generate short-lived, single-use codes using a secure generator. Bind a challenge to the email and flow. Store protected verification material, throttle starts and attempts, invalidate on success and replace the earlier code on resend. Keep codes and personal tokens out of logs. A local fake mailbox may exist only in development. The production API never returns the code to the browser.
4. Only after verification, resolve or create an account. Rotate an opaque session identifier, use a server-side expiring session and a secure HttpOnly cookie with an appropriate SameSite policy. Use HTTPS in production, protect state changes against CSRF, avoid caching private responses and revoke the session on logout. The browser never chooses its principal, wedding or role.
5. Get the active membership and active wedding for every protected action, then authorize the requested record and scope. Missing membership opens onboarding. Sign-in alone reveals no wedding. A manager gets necessary events through active task assignments. A helper only gets their tasks and needed event facts. Admin-only values must be absent from other payloads.
6. Store a planner invitation with a normalized email, assigned role, creator, expiry, one-use token digest and state. Support a pending invitation inbox after verified sign-in. Recheck the verified address, active-wedding constraint, expiry and current status at acceptance. Only the creator invites a second admin. Guard concurrent acceptance, reinvitation and removal.
7. Guest invitations use separate purpose-bound, revocable personal links. Resolve household and wedding from the link. Never accept a caller-supplied household for this path. Allow public details only when explicitly published.

## Application flow and consistency

- Use a same-origin `/api` boundary from the web app to FastAPI. Keep Google credential verification and MongoDB connections on the server. Preserve the underlying five modules in a single deployment. Validate request DTOs, return role-specific response DTOs and document them with OpenAPI.
- Create a wedding and its creator membership atomically. Accept a planner invitation and activate its membership atomically. For multi-document transactions use a transaction-capable local replica set. If development uses a standalone database, implement and test recoverable writes and retries explicitly.
- Wedding planning owns household data. Events owns invitations per event and the RSVP mutation. The household module supplies household limits to the event module. Recalculate guest counts from active records, then derive the organizer’s follow-up. Notifications owns deduplication and read state. Expenses owns agreed costs and payment history.
- After a successful mutation return or reload the authorized view. Re-fetch on focus in the first implementation. On a conflicting change, fetch the current version. Do not silently apply stale input. Real-time sockets can wait.
- Exclude archived households, withdrawn invitations and cancelled events from current attendance totals. Preserve paid expenses and completed work. Archive a wedding by ending memberships and revoking live links.

## Local development and AWS

Use local MongoDB with fictional records. No public deployment or AWS account is required to review the design. Keep external adapters disabled unless explicitly configured. Google authentication is independent of where files are stored.

| Capability | Development | Optional integration |
| --- | --- | --- |
| Email login codes | Isolated development inbox | Amazon SES after sender and environment configuration |
| Invitations and reminders | In-app notices and local email, SMS or WhatsApp previews | SES email test to a verified inbox. Other channels stay simulated. |
| Documents and photos | Metadata fixtures only | Private S3 in Mumbai, `ap-south-1`. Save object keys and metadata in MongoDB. |
| Public sharing | Private by default | Publish selected facts only. Scope photo, album, RSVP and stream access separately. |

For future uploads, authorize identity or purpose-bound upload access in FastAPI. Generate a wedding-scoped object key and short-lived signed upload conditions. Proposed limit is 5 MiB per photo and a five-minute upload window. Verify the stored object before showing it. Receipts and contracts remain admin-only. Keep S3 Block Public Access enabled. The historical CloudFormation file is an optional reference. Running it can create billable resources.

## Design references

- [Google Identity Services verification](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token) and [button integration](https://developers.google.com/identity/gsi/web/guides/display-button)
- [OWASP authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html), [one-time codes](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html), [authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) and [session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [Next.js rewrites](https://nextjs.org/docs/app/api-reference/config/next-config-js/rewrites), [FastAPI cookies](https://fastapi.tiangolo.com/advanced/response-cookies/) and [PyMongo updates](https://www.mongodb.com/docs/languages/python/pymongo-driver/current/crud/update/)
