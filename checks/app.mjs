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
  await c.locator("dialog").waitFor({ state: "hidden" });
  await button(c, "My profile").click();
  await c.getByLabel("Display name").waitFor();
  assert.equal(await c.getByLabel("Display name").inputValue(), "Sam");
  await button(c, "Sign out everywhere").click();
  await c.waitForURL("**/login");
  const b = await login("partner", 320, 568);
  await button(b, "Accept invitation").click();
  await b.locator(".stats").waitFor();
  assert.match(await b.locator(".banner").innerText(), /Priya and Dev/);
  await fits(b);
  for (const name of ["Tasks", "Events", "Guests", "Budget", "Overview"]) {
    await button(b, name).click();
    await fits(b);
  }
  await a.reload();
  await button(a, "Invite").click();
  a.once("dialog", (d) => d.accept());
  await button(a, "Remove").click();
  await button(a, "Remove").waitFor({ state: "detached" });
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
