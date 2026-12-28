# Make My Marriage

**Product Requirements Document**  
Draft 0.1 for review, 27 December 2026

A shared wedding planner for Indian families.

## The problem

A family of four can attend the wedding but send only two people to Haldi. If the couple keeps one guest count for every function, the caterer gets the wrong number. When several relatives are helping, it can also be unclear who should call the caterer.

## What the first release should do

Give the couple one place to plan the wedding, give each organizer a clear responsibility, and let guests reply separately for each ceremony. The dashboard should answer four questions at a glance. What is overdue? Who owns it? How many people are coming to each event? How much remains to pay?

| Who uses it | What they need to do |
| --- | --- |
| Couple and admin | Set up the wedding, invite family members, review the budget and spot overdue work across events. |
| Family organizer | See assigned events, prepare a task list with the couple and update the work they own. |
| Guest or household | Open a personal invitation without signing in, see only the invited events and confirm how many people will attend each one. |

## Proposed minimum viable product (MVP)

Start with Google sign-in for planners, wedding setup, events, organizers, tasks, a shared guest list, digital invitations, attendance replies (RSVPs), reminders, expenses and a dashboard. A family can complete this planning cycle before adding a vendor directory or photo gallery.

**First acceptance test**

Invite the Sharma family to Haldi and the wedding. They confirm two people for Haldi and four for the wedding. When they change Haldi to three, the Haldi total rises by one. The wedding total stays the same.

Families pay suppliers directly. The planner records expenses. It does not transfer funds, book vendors or host live video.

---

# How one RSVP reaches the right person

The couple plans each event separately. Each household has one current reply per invited event. The organizer can see when that reply changes.

## Requirements diagram

```mermaid
flowchart TD
    A["Admin creates events and assigns organizers"] --> B["Admin invites one household to selected events"]
    B --> C["Guest replies for Haldi and the wedding"]
    C --> D["Update each event’s confirmed count"]
    D --> E{"Does the Haldi total differ from the count shared?"}
    E -->|No| F["Keep the current catering plan"]
    E -->|Yes| G["Notify the Haldi food organizer"]
    G --> H["Organizer shares the revised count and records it"]
```

The catering reminder is a proposed extension. If the family has never shared a count, the dashboard shows “No count shared yet” and offers a first update.

## Who owns each part of Haldi?

| Organizer | Responsibility | Task the couple can check |
| --- | --- | --- |
| Vikram | Food | Confirm the latest count with the caterer. |
| Neha | Décor | Approve the flower arrangement. |
| Arjun | Transport | Confirm pickup times with the drivers. |

One ceremony can have many organizers. Give each task one owner so the couple knows whom to contact. A vendor supplies a service and does not automatically get planner access.

---

# What must work in the first release

Use these acceptance criteria to decide whether a family can plan a wedding together. The examples use fictional people and amounts.

| Requirement | Expected behaviour | How to verify it |
| --- | --- | --- |
| 01   Wedding setup | One partner signs in with Google, creates the wedding as admin and invites the other partner. | Each partner joins with their own Google account. Neither can join or create another wedding while linked to this one. |
| 02   Membership | The admin invites and removes organizers and assigns their responsibilities. | After removal, the organizer loses access. Open tasks they owned appear for reassignment. A stranger cannot open the plan. |
| 03   Events | Offer Haldi, Mehndi, Sangeet, Wedding and Reception. Let the admin add a custom event with a date, time and venue. | Add a welcome dinner. It starts with no invited guests or expenses. Editing its venue leaves the other events unchanged. |
| 04   Tasks | Assign one owner and due date per task. Track open, in progress or done. Allow several organizers per event. | Vikram completes the Haldi menu task. It leaves his open list and updates the couple’s dashboard. Neha’s décor task stays open. |
| 05   Guest list | Keep one household record and choose its events. Set an invitation limit per event. | Invite four Sharmas to the wedding and three to Haldi. Sangeet stays off their invitation and its totals do not change. |
| 06   Invitation and RSVP | Let guests use a personal link without signing in. Track pending, attending and declined per event. | A fourth Haldi attendee is rejected. Saving the same reply twice counts it once. Guests cannot see other households or private tasks. |
| 07   Expenses | Record the budget in rupees, each agreed cost and the amount paid. Allow wedding-wide or event expenses. | A ₹40,000 booking with ₹10,000 paid shows ₹30,000 due. The budget includes ₹40,000 once. Reject a payment above the balance. |
| 08   Dashboard and reminders | Show upcoming events, open tasks, owners, replies and budget status to the couple. Organizers see their assigned work. | The owner sees an overdue alert until the task is done. The admin can copy a reminder for guests who have yet to reply. |

**Proposed access rule**

The couple can view the whole budget. Organizers see only the event details and guest counts needed for their work. A guest link grants access only to that household’s invitation and replies.

---

# What comes after the first release

The full product covers engagement, planning, invitations, ceremonies, the wedding day and post-wedding sharing. These release priorities are proposals for review.

## Next release for family coordination

| Feature | What the family can do | Acceptance example |
| --- | --- | --- |
| Guest import | Preview names, phone numbers and likely duplicates before importing a file. | A second import of the same file flags matching contacts for review. |
| Shopping list | Assign each item to an event and buyer. Record its cost on purchase. | Recording the Haldi flowers twice cannot charge the budget twice. |
| Vendor discovery | Find nearby suppliers by area and service. Attach one caterer, decorator or photographer to several events. | The same photographer appears under Haldi and Wedding. Removing one link leaves the other intact. |
| Invitations and reminders | Let the admin review recipients and send invitations or reminders through a chosen channel. | A Haldi reminder reaches only invited households with a pending Haldi reply. |

## Guest experience and public demo

| Feature | What the family can do | Acceptance example |
| --- | --- | --- |
| Wedding website | Add a website for every wedding. The couple chooses public details. Personal invitations and replies stay private. | A visitor can read the public welcome. Only a personal link opens the household’s RSVP. |
| Livestream | Let the couple switch on a livestream link for each event. | A guest sees the link only for an invited event after the couple enables it. |
| Private gallery | Members and guests can upload event photos via a QR code. Albums stay private by default. | An upload QR code does not expose the album. A separate viewing link can be shared and revoked. |
| Public demonstration | Offer a landing page with an interactive “Ashu’s Marriage” example using fictional wedding data. | Visitors can try changing an RSVP and reset the demo. Real wedding data stays separate. |

**How to practise without live services**

Use fictional vendors, invitation previews and a sample stream link. Label simulations clearly. A preview must never mark a message as sent or a bill as paid.

---

# Check the draft against one family

Try this scenario with the couple, one organizer and a guest. Decide what to change before moving to system design.

## Worked example for the Sharma household

The Sharmas are invited to Haldi and the wedding. Their invitation allows up to three at Haldi and four at the wedding. Vikram has already told the caterer to expect 42 people for Haldi. The family changes only its Haldi reply.

| What the couple sees | Before the edit | After the edit |
| --- | --- | --- |
| Sharma family’s reply | 2 at Haldi, 4 at the wedding | 3 at Haldi, 4 at the wedding |
| Haldi attendance | 42 confirmed | 43 confirmed |
| Wedding attendance | 92 confirmed | 92 confirmed |
| Haldi meal estimate | 42 × ₹600 = ₹25,200 | 43 × ₹600 = ₹25,800 |
| Vikram’s follow-up | Last count shared was 42 | Tell the caterer about 43 |

The ₹600 increase changes the forecast only. It creates no payment. If an agreed catering bill replaces the estimate, include only the bill in the budget. Repeating the same reply must leave all totals unchanged.

## Decisions for draft 0.2

These are suggested rules. Tick the ones you would keep and use the space below to revise the others.

- [ ] **Invitation unit** — One household replies for everyone, with a separate limit for each event.
- [ ] **Organizer access** — Only the couple sees the budget. Organizers see assigned events and tasks.
- [ ] **Catering follow-up** — Include the count-change alert in the first release as a practice extension.
- [ ] **Publishing** — Generate a wedding page at setup. Let the couple choose when it goes public.

**Changes for the next draft**



**Suggested pilot test**

Try this with three households. Each should be able to change one reply without help. The organizer should then find the correct count without calling the couple. Record any step where someone needs guidance.

---

## Source and scope

Namaste AI, Season 2, Episode 02, [Ideation & Brainstorming Features using AI](https://drive.google.com/file/d/10Z-9FUy_e_p99e9xMkkYQVBiBoC6XCcm/view?usp=drivesdk), pp. 1–3. See “Features of Projects,” “Summary of our project” and “Let’s create the PRD.” The notes supply the overall product scope. The release order, household limits, suggested access rules, worked examples and tests are proposals for this project.

The Namaste AI course map labels this practice S02, Ideation and requirements. This exercise uses Make My Marriage for its one-page MVP brief and acceptance criteria. System design follows the product review.
