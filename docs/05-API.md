# Proposed API contracts

Use `/api/v1` as the application prefix. These are implementation proposals for Codex. The visual prototype runs without HTTP services. Use response models that exclude protected fields before serialization. Do not expose raw MongoDB documents or accept role assertions from the browser.

| Method and path | Input or precondition | Result |
| --- | --- | --- |
| POST `/auth/email/start` | Email and optional pending-invitation context | Generic 202 response with opaque challenge reference, expiry and retry timing. Keep proof out of the response. |
| POST `/auth/email/verify` | Challenge reference and one-time code | Consume challenge, create or resolve user and issue session. Enforce attempt and time limits. |
| POST `/auth/google` | Google credential and server-bound flow context | Verify provider response and resolve stable subject. Handle account-linking conflicts explicitly. |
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

## Example dashboard decisions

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

## Error and retry behavior

| Status | Client action |
| --- | --- |
| 401 | Resume sign-in. Preserve a safe return path. |
| 403 or 404 | Remove unauthorized content and offer a safe route. Avoid revealing the existence of unrelated weddings. |
| 409 | Refresh current state. Preserve entered values for review. Do not retry a conflicting write automatically. |
| 422 | Show a specific field error and focus the relevant input. |
| 429 | Show when another attempt is allowed. |
| Temporary failure | Keep unsent form data. Reuse the original payment reference if retrying. |

Every mutating endpoint validates input and checks authority for that action. Sign-in requires no membership. Creating a wedding and accepting an invitation require a verified account. Operations on an existing plan require membership and record-level checks. Guest actions require the correct link scope. A read-only guest link never becomes a planner identity. Keep personal links out of analytics and logs.
