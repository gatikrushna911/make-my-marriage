import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";

const browser = await chromium.launch(
  process.env.MMM_CHROME
    ? { executablePath: process.env.MMM_CHROME }
    : process.platform === "win32"
      ? { channel: "msedge" }
      : {},
);
const base = "http://localhost:3300";
const run = randomUUID().slice(0, 8);
const errors = [];
const button = (page, name) => page.getByRole("button", { name, exact: true });
async function fits(p) {
  const overflow = await p.evaluate(() =>
    [
      ...document.querySelectorAll(
        "body,.barIn,nav,.choicePanel,.loginBox,.scrollPane,.stats,.card,.banner",
      ),
    ]
      .filter((e) => e.scrollWidth > e.clientWidth + 2)
      .map((e) => [e.className, e.scrollWidth, e.clientWidth]),
  );
  assert.deepEqual(overflow, []);
}
async function login(who, width, height, returning = false) {
  const p = await browser.newPage({
    viewport: { width, height },
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(25000);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(who === "partner" ? "http://127.0.0.1:3300" : base);
  await p.locator("#heroTitle").waitFor();
  await fits(p);
  await button(p, "Sign in").focus();
  await p.keyboard.press("Enter");
  await p.waitForURL("**/login");
  await p.locator(".smallNote").waitFor();
  assert.equal(await p.locator("#loginError").innerText(), "");
  await p.locator("#email").fill(who + run + "@example.com");
  await fits(p);
  const start = p.waitForResponse((r) => r.url().endsWith("/auth/email/start"));
  await p.keyboard.press("Enter");
  const { challenge } = await (await start).json();
  const code = (await readFile(".local/mail/" + challenge + ".txt", "utf8"))
    .trim()
    .split("\n")[1];
  assert(await p.getByText(/Resend in/).isDisabled());
  await p.locator("#code").fill(code);
  await p.keyboard.press("Enter");
  await p.waitForURL("**/dashboard");
  await p.locator(returning ? ".stats" : ".choicePanel").waitFor();
  await fits(p);
  return p;
}
try {
  const guest = await browser.newPage();
  await guest.goto(base + "/dashboard");
  await guest.waitForURL("**/login");
  await guest.route("**/auth/google/start", (route) => route.abort());
  await guest.reload();
  await guest.getByText(/Google sign-in is unavailable/).waitFor();
  await guest.getByLabel("Email address").fill("fallback@example.com");
  await guest.close();
  const a = await login("creator", 1366, 768);
  const retryAfter = Date.now() + 31000;
  await a.getByText("Create a wedding").click();
  for (const [name, value] of Object.entries({
    name: "Priya",
    partner: "Dev",
    city: "Pune",
    day: "2027-11-20",
    budget: "500000",
  })) {
    await a.locator("[name=" + name + "]").fill(value);
  }
  await button(a, "Create wedding").click();
  await a.locator(".stats").waitFor();
  await fits(a);
  await button(a, "Events").click();
  await button(a, "Add event").click();
  await a.setViewportSize({ width: 390, height: 840 });
  await fits(a);
  for (const [field, value] of Object.entries({
    name: "Welcome dinner",
    day: "2027-11-19",
    time: "18:45",
    venue: "Garden",
    description: "Meet by the gate",
  })) {
    await a.locator("[name=" + field + "]").fill(value);
  }
  await button(a, "Save event").click();
  await button(a, "Edit Welcome dinner").click();
  assert.equal(await a.locator("[name=time]").inputValue(), "18:45");
  await a.locator("[name=venue]").fill("Terrace");
  await button(a, "Save changes").click();
  await a.getByText("Terrace", { exact: true }).waitFor();
  await a.reload();
  await button(a, "Events").click();
  await a.getByText("Terrace", { exact: true }).waitFor();
  await fits(a);
  const eventRows = await (await a.request.get(base + "/api/v1/events")).json();
  const dinner = eventRows.find((e) => e.name === "Welcome dinner");
  assert.equal(dinner.confirmed, 0);
  assert.equal(dinner.pending, 0);
  const stale = await a.request.patch(base + "/api/v1/events/" + dinner.id, {
    headers: { Origin: base },
    data: { status: "cancelled", revision: 0 },
  });
  assert.equal(stale.status(), 409);
  a.once("dialog", (d) => d.accept());
  await button(a, "Cancel Welcome dinner").click();
  await button(a, "Edit Welcome dinner").waitFor({ state: "detached" });
  await button(a, "Edit Wedding").click();
  await a.locator("[name=day]").fill("2027-11-21");
  await button(a, "Save changes").click();
  await a.locator(".banner").getByText("21 November 2027").waitFor();
  await a.setViewportSize({ width: 1366, height: 768 });
  await button(a, "Overview").click();
  console.log(
    "PASS event create, edit, reload, stale cancellation, cancel and wedding reschedule",
  );
  await button(a, "Guests").click();
  await button(a, "Add household").click();
  await a.getByLabel("Household name").fill("Sharma family");
  await a.getByLabel("Adults", { exact: true }).fill("2");
  await a.getByLabel("Children", { exact: true }).fill("1");
  await a.getByRole("checkbox", { name: "Wedding", exact: true }).check();
  await a.getByLabel("Maximum").fill("2");
  await button(a, "Save household").click();
  await a.getByText("Household saved.").waitFor();
  await button(a, "Preview RSVP reminders").click();
  await a.locator(".previewBox").getByText("Sharma family").waitFor();
  await button(a, "Close preview").click();
  await a.locator(".householdList summary").first().click();
  a.once("dialog", (d) => d.accept());
  await button(a, "Create RSVP link").click();
  {
    const url = await a.getByLabel("Private RSVP link").inputValue();
    const guest = await browser.newPage({
      viewport: { width: 375, height: 812 },
    });
    guest.setDefaultTimeout(8000);
    await guest.goto(url);
    await guest.getByText("Wedding", { exact: true }).waitFor();
    assert.equal(await guest.locator(".replyBox").count(), 1);
    await guest.getByLabel("RSVP").selectOption("declined");
    await button(guest, "Save reply").click();
    await guest
      .getByText("Current reply: declined", { exact: false })
      .waitFor();
    await guest.getByLabel("RSVP").selectOption("accepted");
    await guest.getByLabel("Children").fill("1");
    await button(guest, "Save reply").click();
    await guest.getByText("Choose between 1 and 2 guests.").waitFor();
    await guest.getByLabel("Adults").fill("1");
    await button(guest, "Save reply").click();
    await guest
      .getByText("Current reply: accepted (2)", { exact: false })
      .waitFor();
    await fits(guest);
    await guest.reload();
    await guest
      .getByText("Current reply: accepted (2)", { exact: false })
      .waitFor();
    await a.reload();
    await a.locator(".stats").waitFor();
    assert.equal(await a.locator(".stat strong").nth(1).innerText(), "2");
    await button(a, "Guests").click();
    await a.locator(".householdList summary").first().click();
    a.once("dialog", (d) => d.accept());
    await button(a, "Revoke link").click();
    await a.getByText("Link revoked.").waitFor();
    await guest.reload();
    await guest
      .getByText("This invitation has expired or been revoked.")
      .waitFor();
    await guest.close();
  }
  await button(a, "Overview").click();
  console.log(
    "PASS household, mobile guest reply, headcount limit, reload and revocation",
  );
  await button(a, "Invite").click();
  const address = "partner" + run + "@example.com";
  await a.locator("[name=email]").fill(address);
  await a.locator("select").selectOption("admin");
  await button(a, "Invite planner").click();
  await button(a, "Revoke").waitFor();
  const c = await login("third", 390, 844);
  assert(!/Priya|Dev/.test(await c.locator("body").innerText()));
  await button(c, "My profile").click();
  await c.getByLabel("Display name").fill("Sam");
  assert.equal(await c.getByRole("button", { name: /^Link / }).count(), 0);
  await button(c, "Save name").click();
  await c.getByText("Name saved").waitFor();
  await c.locator(".brand").click();
  await button(c, "My profile").waitFor();
  await c.reload();
  await button(c, "Dashboard").first().click();
  await c.waitForURL("**/dashboard");
  await button(c, "My profile").click();
  await c.getByLabel("Display name").waitFor();
  assert.equal(await c.getByLabel("Display name").inputValue(), "Sam");
  await c.getByText("Manage sessions").click();
  c.once("dialog", (d) => d.accept());
  await button(c, "Sign out everywhere").click();
  await c.waitForURL("**/login");
  const b = await login("partner", 320, 568);
  await button(b, "Accept invitation").click();
  await b.locator(".stats").waitFor();
  assert.match(await b.locator(".banner").innerText(), /Priya and Dev/);
  await fits(b);
  await button(b, "Tasks").click();
  await button(b, "Add task").click();
  await fits(b);
  await b.getByLabel("Task title").fill("Confirm flowers");
  await b
    .locator(".taskEditor select[name=event]")
    .selectOption({ label: "Wedding" });
  await b.locator(".taskEditor select[name=priority]").selectOption("high");
  await b.getByLabel("Due date").fill("2027-11-19");
  await button(b, "Save task").click();
  await button(b, "Mine").click();
  await b.locator(".workItem summary").click();
  await fits(b);
  await button(b, "Edit task").click();
  await b.getByLabel("Task title").fill("Confirm wedding flowers");
  await button(b, "Save changes").click();
  await b.locator(".workItem summary").click();
  await b.locator(".workActions select").selectOption("completed");
  await b.getByText("1 of 1 completed").waitFor();
  await button(b, "Completed").click();
  await b.locator(".workItem summary").click();
  await b.locator(".workActions select").selectOption("in_progress");
  await b.getByText("0 of 1 completed").waitFor();
  await b.reload();
  await button(b, "Tasks").click();
  await b.getByText("Confirm wedding flowers", { exact: true }).waitFor();
  await b.locator(".workMeta").filter({ hasText: "In progress" }).waitFor();
  console.log("PASS mobile task create, edit, complete, reopen, reload");
  await button(b, "Budget").click();
  await button(b, "Edit budget").click();
  await b.getByLabel("Wedding budget (INR)").fill("10000");
  await button(b, "Save budget").click();
  await button(b, "Add expense").click();
  await b.getByLabel("Expense or vendor name").fill("Garden booking");
  await b.getByLabel("Category").fill("Venue");
  await b.getByLabel("Agreed amount (INR)").fill("12000.50");
  await fits(b);
  await button(b, "Save expense").click();
  await b.locator(".costOver").first().waitFor();
  await b
    .locator(".costItem summary")
    .filter({ hasText: "Garden booking" })
    .click();
  await b.getByLabel("Payment amount (INR)").fill("12500");
  await button(b, "Record payment").click();
  await b.locator(".costItem [role=alert]").waitFor();
  await b.getByLabel("Payment amount (INR)").fill("2500.25");
  await button(b, "Record payment").click();
  await b.getByText("Payment history", { exact: true }).waitFor();
  await fits(b);
  await b.reload();
  await button(b, "Budget").click();
  assert.match(await b.locator(".costGrid").innerText(), /9,500.25/);
  console.log("PASS mobile budget, overrun, deposit, overpayment and reload");
  await button(b, "Planning reminders").click();
  await b.locator(".reminderOpen").filter({ hasText: "outstanding" }).waitFor();
  await button(b, "Mark all as read").click();
  await b.getByText("0 unread", { exact: true }).waitFor();
  await b.reload();
  await button(b, "Planning reminders").click();
  await b.getByText("0 unread", { exact: true }).waitFor();
  await b.locator(".reminderOpen").filter({ hasText: "outstanding" }).click();
  await b.locator(".costGrid").waitFor();
  console.log("PASS RSVP preview, mobile read state, reminder navigation");
  await button(b, "Overview").click();
  await button(b, "Vendors").click();
  await button(b, "Add vendor").click();
  await b.getByLabel("Vendor name").fill("Lotus studio");
  await b.locator(".vendorForm input[name=category]").fill("Photography");
  await b.locator(".vendorForm select[name=status]").selectOption("booked");
  await b.locator(".vendorForm input[name=amount]").fill("30000");
  await b.getByRole("checkbox", { name: "Wedding", exact: true }).check();
  await fits(b);
  await button(b, "Save vendor").click();
  await b.locator(".supplier>summary").click();
  await button(b, "Add expense").click();
  await fits(b);
  await button(b, "Save expense").click();
  await b.locator(".supplier .costItem summary").click();
  await b.getByLabel("Payment amount (INR)").fill("5000");
  await button(b, "Record payment").click();
  await b
    .locator(".vendorTotals")
    .getByText(/25,000/)
    .waitFor();
  await fits(b);
  await b.reload();
  await button(b, "Budget").click();
  await b
    .locator(".costGrid")
    .locator("div")
    .filter({ hasText: "Committed" })
    .getByText(/42,000[.]50/)
    .waitFor();
  await button(b, "Vendors").click();
  await b.locator(".supplier>summary").click();
  await b
    .locator(".vendorTotals")
    .getByText(/25,000/)
    .waitFor();
  console.log("PASS mobile vendor, package, deposit, balance and reload");
  for (const name of ["Tasks", "Events", "Guests", "Budget", "Overview"]) {
    await button(b, name).click();
    await fits(b);
  }
  await a.reload();
  await button(a, "Invite").click();
  a.once("dialog", (d) => d.accept());
  await button(a, "Remove").click();
  await button(a, "Remove").waitFor({ state: "detached" });
  await button(a, "Tasks").click();
  await button(a, "Unassigned").click();
  await a.locator(".workItem summary").click();
  await button(a, "Assign task").click();
  await a.locator("select[name=owner]").selectOption({ index: 1 });
  await button(a, "Save changes").click();
  await button(a, "Mine").click();
  await a.locator(".workItem summary").click();
  a.once("dialog", (d) => d.accept());
  await button(a, "Cancel task").click();
  await a.getByText("0 of 0 completed").waitFor();
  console.log("PASS removed planner reassignment and cancellation");
  await b.reload();
  await b.locator(".choicePanel").waitFor();
  assert(!/Priya/.test(await b.locator("body").innerText()));
  await button(b, "Sign out").click();
  await b.waitForURL("**/login");
  await b.goto(base + "/dashboard");
  await b.waitForURL("**/login");
  const original = await a.locator(".banner h1").innerText();
  await button(a, "Account").click();
  await button(a, "Sign out").click();
  await a.waitForURL("**/login");
  assert.equal((await a.request.get(base + "/api/v1/dashboard")).status(), 401);
  await a.goto(base + "/dashboard");
  await a.waitForURL("**/login");
  await new Promise((resolve) =>
    setTimeout(resolve, Math.max(0, retryAfter - Date.now())),
  );
  const returning = await login("creator", 1366, 768, true);
  assert.equal(await returning.locator(".banner h1").innerText(), original);
  await returning.reload();
  await returning.locator(".stats").waitFor();
  assert.equal(await returning.locator(".banner h1").innerText(), original);
  console.log(
    "PASS Home -> Sign in -> OTP -> onboarding -> create wedding -> logout -> protected route denied -> new OTP -> same wedding -> reload",
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS keyboard, desktop, mobile, separate sessions, shared plan, unrelated account, removal and logout",
  );
} finally {
  await browser.close();
}
