import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch(
  process.platform === "win32" ? { channel: "msedge" } : {},
);
const date = (n) => new Date(Date.now() + 86400000 * n).toISOString();
const plan = {
  state: "ready",
  role: "admin",
  email: "test@example.org",
  day: date(5),
  city: "Udaipur",
  couple: { partner1_name: "Priya", partner2_name: "Dev" },
  unread: 1,
  reminders: [
    {
      id: "late",
      title: "1 overdue task",
      detail: "Catering",
      target: "tasks",
      kind: "overdue",
      read: false,
    },
  ],
  events: ["Wedding", "Haldi", "Past"].map((name, i) => ({
    name,
    date: date([5, 2, -1][i]),
    venue: "Courtyard",
    id: String(i),
    confirmed: 12,
    pending: 2,
  })),
  tasks: ["Flowers", "Done", "Catering"].map((title, i) => ({
    title,
    status: i === 1 ? "completed" : "todo",
    due: date([2, -3, -2][i]),
    unassigned: true,
  })),
  team: { members: [], pending: [], partner_open: true },
  households: [],
  summary: {
    total_tasks: 3,
    completed_tasks: 1,
    wedding_guests: 12,
    budget_paise: 50000000,
    committed_paise: 30000000,
    paid_paise: 20000000,
    balance_paise: 10000000,
    projected_paise: 55000000,
  },
};
try {
  for (const width of [1366, 768, 390, 320]) {
    const p = await browser.newPage({ viewport: { width, height: 810 } });
    p.setDefaultTimeout(3500);
    let data = plan;
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.route("**/api/v1/notifications/read", (r) =>
      r.fulfill({ json: [] }),
    );
    await p.route("**/api/v1/dashboard", (r) => r.fulfill({ json: data }));
    await p.goto("http://localhost:3300/dashboard");
    const cards = p.locator(".overviewCards");
    await cards.waitFor();
    assert.deepEqual(await cards.locator(".mainCell b").allTextContents(), [
      "Haldi",
      "Wedding",
      "Catering",
      "Flowers",
    ]);
    assert.match(await cards.innerText(), /50,000 over/);
    assert.match(await p.locator(".stats").innerText(), /2 pending replies/);
    const wide = await p
      .locator(".appBar,.barIn,.content,.card,.stat,.row,.cap")
      .evaluateAll((els) =>
        els
          .filter((e) => e.scrollWidth > e.clientWidth + 1)
          .map((e) => e.className),
      );
    assert.deepEqual(wide, [], String(width) + " overflow " + wide);
    const button = (name) => p.getByRole("button", { name, exact: true });
    await button("Planning reminders").click();
    await p
      .locator(".reminderOpen")
      .filter({ hasText: "1 overdue task" })
      .click();
    await p.locator(".viewTitle h2").getByText("Tasks").waitFor();
    await button("Overview").click();
    await button("View all ? Upcoming events").click();
    await p.getByText("Past", { exact: true }).waitFor();
    data = {
      ...plan,
      day: null,
      city: null,
      events: [],
      tasks: [],
      summary: {
        ...plan.summary,
        budget_paise: 0,
        total_tasks: 0,
        completed_tasks: 0,
      },
    };
    await p.reload();
    await p.getByText("No budget set.").waitFor();
    await p.getByText("Date undecided").waitFor();
    for (const role of ["manager", "member"]) {
      data = {
        ...data,
        role,
        summary: undefined,
        team: undefined,
        reminders: [],
      };
      await p.reload();
      await p.locator(".helper").waitFor();
      assert.equal(await p.locator(".stats,.overviewCards").count(), 0);
    }
    assert.deepEqual(errors, []);
    console.log("PASS dashboard", width);
    await p.close();
  }
} finally {
  await browser.close();
}
