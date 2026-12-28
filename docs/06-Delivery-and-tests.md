# Delivery and acceptance

## Suggested build order

1. **Routes and identity.** Implement the three Next.js routes with the supplied layout, reusable typography and responsive navigation. Add FastAPI account verification, logout and the current-account endpoint. Centralize access checks. Use a development mailbox and fake provider only in tests and development.
2. **First membership.** Create a wedding, invite a partner, review an invitation, accept it and return to the same plan from a different browser profile. Enforce one active wedding. Verify revocation and role-scoped reads.
3. **First dashboard.** Add current counts, tasks, dates, deadlines and balances through module-owned queries. Show initial loading, empty, denied, stale and failure states. Preserve the sticky title and navigation.
4. **One real guest workflow.** Add household invitations and an independent guest reply. Run the Haldi test end to end and confirm that the organizer sees the right follow-up.
5. **Costs and reminders.** Implement payments and meal-bill replacement. Add notification deduplication and local campaign previews. Evaluate optional integrations only after these checks pass.

## Tests to automate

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

## What is ready for review

The HTML pages simulate both sign-in methods, initial setup, partner and organizer invitations in one browser, role-specific workspaces, tasks, event counts, the Sharma example and budget recording. The sample and user-created plans use separate local state. These checks exercise UX behavior only.

The next implementation still needs provider credentials, real verification, trusted sessions, durable MongoDB writes, protected API responses, full multi-event household editing, external guest invitation pages and delivery integrations. The optional AWS template has not been deployed. Before real use, test the complete system with multiple clients and actual database constraints.

