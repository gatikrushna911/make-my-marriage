"use client";
import { useEffect, useRef, useState } from "react";
import ReminderBell, { type Reminder } from "./reminders";
import Vendors, { type Vendor } from "./vendors";
import Budget, { type Finances, money } from "./budget";
import Tasks, { type Task } from "./tasks";
import Guests from "./guests";
import EventList, { type Ceremony } from "./events";
import Profile, { LoadingFields } from "./profile";
import { api, Brand, Icon } from "../shared";

const roles = { admin: "Partner", manager: "Organizer", member: "Helper" };
type Role = keyof typeof roles;
type Person = { id: string; email: string; role: Role; removable?: boolean };
type Setup = {
  state: "setup";
  email: string;
  invitations: { id: string; role: Role; title: string }[];
};
type Plan = {
  state: "ready";
  role: Role;
  email: string;
  day: string | null;
  city: string | null;
  unread: number;
  reminders: Reminder[];
  couple: { partner1_name: string; partner2_name: string };
  events: Ceremony[];
  tasks: Task[];
  team?: { members: Person[]; pending: Person[]; partner_open: boolean };
  households?: string[];
  vendors?: Vendor[];
  summary?: Finances & {
    wedding_guests: number;
    total_tasks: number;
    completed_tasks: number;
  };
};
type Data = Setup | Plan;
type Save = (path: string, body?: unknown, method?: string) => Promise<boolean>;
const tabs = ["Overview", "Events", "Guests", "Tasks", "Budget", "Vendors"];
const icons = ["home", "calendar", "guests", "tasks", "wallet", "pin"];
const day = (s: string) =>
  new Date(s).toLocaleDateString("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
export default function Dashboard() {
  const [data, setData] = useState<Data>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [profile, setProfile] = useState(false);
  useEffect(() => {
    const sync = () => setProfile(location.hash === "#profile");
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const version = useRef(0);
  async function load() {
    const v = ++version.current;
    try {
      const result = await api<Data>("dashboard");
      if (v === version.current) setData(result);
    } catch (e) {
      if (v === version.current) {
        setData(undefined);
        setError((e as Error).message);
      }
    }
  }
  useEffect(() => {
    function clear() {
      version.current++;
      setData(undefined);
    }
    function refresh() {
      if (location.hash === "#profile") {
        version.current++;
        return;
      }
      void load();
    }
    function restore(e: PageTransitionEvent) {
      if (e.persisted) location.reload();
    }
    refresh();
    window.addEventListener("hashchange", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("pagehide", clear);
    window.addEventListener("pageshow", restore);
    return () => {
      window.removeEventListener("hashchange", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pagehide", clear);
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  const save: Save = async (path, body = {}, method = "POST") => {
    if (busy) return false;
    setBusy(true);
    setError("");
    try {
      await api(path, body, method);
      if (path === "auth/logout") {
        version.current++;
        setData(undefined);
        location.replace("/login");
      } else await load();
      return true;
    } catch (e) {
      setError((e as Error).message);
      if ([403, 404, 409].includes((e as { status: number }).status))
        await load();
      return false;
    } finally {
      setBusy(false);
    }
  };
  if (profile) return <Profile />;
  if (!data && !error)
    return (
      <main className="setup">
        <header className="loginBar">
          <Brand />
        </header>
        <section
          className="card profilePage"
          role="status"
          aria-label="Opening your planner"
        >
          <div className="placeholder titleLine" />
          <LoadingFields />
        </section>
      </main>
    );
  if (!data)
    return (
      <main className="loading">
        {error ? (
          <div role="alert">
            {error}{" "}
            <button className="link" onClick={() => location.reload()}>
              Retry
            </button>{" "}
            · <a href="/login">Sign in</a>
          </div>
        ) : (
          "Opening your planner…"
        )}
      </main>
    );

  const out = (
    <>
      {" "}
      <button
        className="back"
        disabled={busy}
        onClick={() => (location.hash = "profile")}
      >
        <Icon name="user" /> My profile
      </button>
      <button
        disabled={busy}
        className="back"
        onClick={() => save("auth/logout")}
      >
        <Icon name="exit" />
        Sign out
      </button>
    </>
  );
  const warning = error && (
    <div role="alert" className="notice">
      {error}
      <button className="link" onClick={() => setError("")}>
        Dismiss
      </button>
    </div>
  );
  return data.state === "setup" ? (
    <main className="setup">
      <header className="loginBar">
        <Brand />
        <div className="setup-actions">{out}</div>
      </header>
      <Onboarding
        key={data.email}
        data={data}
        save={save}
        busy={busy}
        warning={warning}
      />
    </main>
  ) : (
    <Workspace
      key={data.email + data.role}
      data={data}
      save={save}
      busy={busy}
      out={out}
      warning={warning}
    />
  );
}

type Props = { save: Save; busy: boolean; warning: React.ReactNode };

function Onboarding({ data, save, busy, warning }: Props & { data: Setup }) {
  const [mode, setMode] = useState(data.invitations.length ? "join" : "");
  return (
    <section
      className={"choicePanel " + (mode === "create" ? "formPanel" : "")}
    >
      {warning}
      {!mode ? (
        <>
          <h1>
            Let’s get <em>planning.</em>
          </h1>
          <p>Signed in as {data.email}</p>
          {["Create a wedding", "Join a wedding"].map((title, i) => (
            <button
              key={title}
              className="optionCard"
              onClick={() => setMode(i ? "join" : "create")}
            >
              <span className={"statIcon tone" + i}>
                <Icon name={i ? "guests" : "calendar"} />
              </span>
              <span className="mainCell">
                <b>{title}</b>
                <small>
                  {i
                    ? "Check for invitations to this account."
                    : "Set the date and choose your events."}
                </small>
              </span>
              <Icon name="next" />
            </button>
          ))}
          <a className="link" href="/#features">
            Explore a sample wedding →
          </a>
        </>
      ) : (
        <div className="welcomeBox">
          {mode === "join" ? (
            <>
              <h1>
                Your <em>invitations.</em>
              </h1>
              {!data.invitations.length && (
                <>
                  <p>
                    No invitations for {data.email}. If one has expired, ask the
                    couple for a new invitation.
                  </p>
                  <button className="outline" onClick={() => location.reload()}>
                    Check again
                  </button>
                </>
              )}
              {data.invitations.map((i) => (
                <div key={i.id}>
                  <p>
                    <b>{i.title}</b> · {roles[i.role]}
                  </p>
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() =>
                      save("member-invitations/" + i.id + "/accept")
                    }
                  >
                    Accept invitation
                  </button>
                  <button
                    className="link danger"
                    disabled={busy}
                    onClick={() =>
                      save("member-invitations/" + i.id + "/decline")
                    }
                  >
                    Decline
                  </button>
                </div>
              ))}
            </>
          ) : (
            <>
              <h1>
                Your <em>wedding.</em>
              </h1>
              <p>Choose your celebrations. Invite your partner after setup.</p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  save("weddings", {
                    name: f.get("name"),
                    partner: f.get("partner"),
                    city: f.get("city"),
                    day: f.get("day"),
                    budget_paise: Number(f.get("budget")) * 100,
                    ceremonies: f.getAll("events"),
                  });
                }}
              >
                <div className="pair">
                  <label>
                    Your name
                    <input required name="name" maxLength={20} />
                  </label>
                  <label>
                    Partner’s name
                    <input required name="partner" maxLength={20} />
                  </label>
                </div>
                <div className="pair">
                  <label>
                    Wedding date
                    <input
                      required
                      type="date"
                      name="day"
                      min="2000-01-01"
                      max="2100-12-31"
                    />
                  </label>
                  <label>
                    City
                    <input required name="city" maxLength={32} />
                  </label>
                </div>
                <label>
                  Wedding budget (₹)
                  <input
                    required
                    type="number"
                    name="budget"
                    defaultValue="0"
                    min="0"
                    max="99999999"
                  />
                </label>
                <fieldset className="checkEvents">
                  <legend>Events</legend>
                  <div>
                    {["Haldi", "Mehndi", "Sangeet", "Wedding", "Reception"].map(
                      (n) => (
                        <label key={n}>
                          <input
                            type="checkbox"
                            name="events"
                            value={n}
                            defaultChecked
                            disabled={n === "Wedding"}
                          />
                          {n}
                        </label>
                      ),
                    )}
                  </div>
                </fieldset>
                <button disabled={busy} className="primary submit">
                  Create wedding <Icon name="right" />
                </button>
              </form>
            </>
          )}
          <button className="link" onClick={() => setMode("")}>
            Back
          </button>
        </div>
      )}
    </section>
  );
}

function Workspace({
  data: d,
  save,
  busy,
  warning,
  out,
}: Props & { data: Plan; out: React.ReactNode }) {
  const [tab, setTab] = useState(0),
    [menu, setMenu] = useState(false);
  const s = d.summary,
    team = d.team;
  const { partner1_name: a, partner2_name: b } = d.couple;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  const [reminders, setReminders] = useState(false);
  const ist = { timeZone: "Asia/Kolkata" };
  const calendarDate = (time: number | string) =>
    new Date(time).toLocaleDateString("sv-SE", ist);
  const days = d.day
    ? (Date.parse(calendarDate(d.day)) - Date.parse(calendarDate(now))) /
      86400000
    : null;
  const upcoming = d.events
    .filter((e) => Date.parse(e.date) >= now)
    .sort((x, y) => Date.parse(x.date) - Date.parse(y.date));
  const open = d.tasks
    .filter((t) => t.status !== "completed")
    .sort((x, y) => Date.parse(x.due) - Date.parse(y.due));
  const pending = d.events.find((e) => e.name === "Wedding")?.pending ?? 0;
  const over = s ? s.projected_paise - s.budget_paise : 0;
  const meter = (value: number, total: number) => (
    <span className="barMeter" aria-hidden="true">
      <i
        style={{
          width: (total ? Math.min(100, (100 * value) / total) : 0) + "%",
        }}
      />
    </span>
  );
  function cap(title: string, target: number, label = "View all") {
    return (
      <div className="cap">
        <h3>{title}</h3>
        <button
          className="link"
          aria-label={label + " ? " + title}
          onClick={() => select(target)}
        >
          {label}
        </button>
      </div>
    );
  }
  function select(i: number) {
    setReminders(false);
    setTab(i);
    setMenu(false);
  }
  const events = (
    <section className="card">
      <div className="cap">
        <h3>Celebrations</h3>
      </div>
      {!d.events.length && <p className="empty">No ceremonies assigned yet.</p>}
      {d.events.map((e) => (
        <div className="row" key={e.id}>
          <span className="mainCell">
            <b>{e.name}</b>
            <small>
              {day(e.date)} ·{" "}
              {new Date(e.date).toLocaleTimeString("en-IN", {
                timeZone: "Asia/Kolkata",
                hour: "2-digit",
                minute: "2-digit",
              })}{" "}
              IST
            </small>
            <small>Venue · {e.venue}</small>
          </span>
          {e.confirmed !== undefined && (
            <span className="muted">
              {e.confirmed} confirmed
              <br />
              {e.pending} pending
            </span>
          )}
        </div>
      ))}
    </section>
  );
  const tasks = (
    <Tasks
      items={d.tasks}
      events={d.events}
      members={team?.members}
      email={d.email}
      busy={busy}
      save={save}
      now={now}
    />
  );
  return (
    <div
      className={"dashboard " + (!s ? "helper" : "")}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setMenu(false);
          setReminders(false);
        }
      }}
    >
      <header className="appBar">
        <div className="barIn">
          <Brand />
          {s && (
            <nav aria-label="Wedding planner">
              {tabs.map((t, i) => (
                <button
                  key={t}
                  className="navLink"
                  aria-current={i === tab ? "page" : undefined}
                  onClick={() => select(i)}
                >
                  <Icon name={icons[i]} />
                  {t}
                </button>
              ))}
            </nav>
          )}
          <div className="tools">
            <ReminderBell
              open={reminders}
              toggle={() => {
                setMenu(false);
                setReminders(!reminders);
              }}
              items={d.reminders}
              busy={busy}
              save={save}
              go={(target) => {
                const index = { tasks: 3, events: 1, budget: 4, guests: 2 }[
                  target
                ];
                if (s) select(index);
                else {
                  setReminders(false);
                  document
                    .getElementById(
                      target === "tasks" ? "assigned-tasks" : "assigned-events",
                    )
                    ?.scrollIntoView({ block: "start" });
                }
              }}
            />
            <button
              className="profile tool"
              aria-expanded={menu}
              onClick={() => {
                setReminders(false);
                setMenu(!menu);
              }}
            >
              <Icon name="user" />
              Account <Icon name="down" />
            </button>
            {menu && (
              <div className="popover">
                <b>{d.email}</b>
                <small>
                  {roles[d.role]} · {d.unread} unread
                </small>
                {team && (
                  <button onClick={() => select(6)}>
                    <Icon name="guests" />
                    Planning team
                  </button>
                )}
                {out}
              </div>
            )}
          </div>
        </div>
      </header>
      <div className="banner">
        <div>
          <h1
            className={
              a.length + b.length > 22
                ? "longer"
                : a.length + b.length > 14
                  ? "long"
                  : ""
            }
          >
            {a} <em>and</em> {b}
          </h1>
          <div className="subline">
            <span>
              <Icon name="calendar" />
              {d.day ? day(d.day) : "Date undecided"}
            </span>
            <span>
              <Icon name="pin" />
              {d.city || "City undecided"}
            </span>
            <span>
              <Icon name="heart" />
              {days === null
                ? "Planning underway"
                : days === 1
                  ? "1 day to go"
                  : days > 0
                    ? days + " days to go"
                    : days === 0
                      ? "Wedding day"
                      : "Married"}
            </span>
          </div>
        </div>
      </div>
      <main
        className="scrollPane"
        key={tab}
        tabIndex={0}
        onClick={() => {
          setMenu(false);
          setReminders(false);
        }}
      >
        <div className="content">
          {warning}
          <div className="viewTitle">
            <h2>
              {s
                ? ["Wedding overview", ...tabs.slice(1), "Planning team"][tab]
                : roles[d.role]}
            </h2>
            {s && tab === 0 && (
              <button className="primary small" onClick={() => select(6)}>
                <Icon name="plus" />
                Invite
              </button>
            )}
          </div>
          {!s ? (
            <div className="columns">
              <div id="assigned-tasks">{tasks}</div>
              <div id="assigned-events">{events}</div>
            </div>
          ) : (
            <>
              {tab === 0 && (
                <>
                  <div className="stats">
                    {[
                      d.events.length,
                      s.wedding_guests,
                      s.completed_tasks + " / " + s.total_tasks,
                      money(s.committed_paise),
                    ].map((n, i) => (
                      <button
                        className="stat"
                        key={i}
                        onClick={() => select(i + 1)}
                      >
                        <span className="statLabel">
                          <span className={"statIcon tone" + i}>
                            <Icon name={icons[i + 1]} />
                          </span>
                          {
                            [
                              "Events",
                              "Wedding guests",
                              "Tasks done",
                              "Committed",
                            ][i]
                          }
                        </span>
                        <strong>{n}</strong>
                        <span className="statNote">
                          {
                            [
                              upcoming.length + " upcoming",
                              pending + " pending replies",
                              s.total_tasks
                                ? meter(s.completed_tasks, s.total_tasks)
                                : "No tasks yet",
                              money(s.balance_paise) + " still due",
                            ][i]
                          }
                        </span>
                      </button>
                    ))}
                  </div>
                  <div className="columns overviewCards">
                    <section className="card">
                      {cap("Upcoming events", 1)}
                      {!upcoming.length && (
                        <p className="empty">
                          No upcoming ceremonies. View all to see the full
                          schedule.
                        </p>
                      )}
                      {upcoming.slice(0, 3).map((e) => {
                        const date = new Date(e.date);
                        return (
                          <div className="row eventRow" key={e.id}>
                            <time
                              className="dateTile"
                              dateTime={e.date}
                              aria-label={day(e.date)}
                            >
                              <b>
                                {date.toLocaleDateString("en-GB", {
                                  ...ist,
                                  day: "2-digit",
                                })}
                              </b>
                              <small>
                                {date.toLocaleDateString("en-GB", {
                                  ...ist,
                                  month: "short",
                                })}
                              </small>
                            </time>
                            <span className="mainCell">
                              <b>{e.name}</b>
                              <small>{e.venue || "Venue undecided"}</small>
                            </span>
                            <span className="due">
                              {date.toLocaleTimeString("en-IN", {
                                ...ist,
                                hour: "2-digit",
                                minute: "2-digit",
                              })}{" "}
                              IST
                            </span>
                          </div>
                        );
                      })}
                    </section>
                    <section className="card">
                      {cap("Priority tasks", 3)}
                      {!open.length && (
                        <p className="empty">
                          {d.tasks.length
                            ? "All tasks completed."
                            : "No tasks yet."}
                        </p>
                      )}
                      {open.slice(0, 3).map((t, i) => (
                        <div className="row" key={i}>
                          <span className="mainCell">
                            <b>{t.title}</b>
                            <small>
                              {t.status === "in_progress"
                                ? "In progress"
                                : "To do"}
                              {t.priority === "high" && " / High priority"}
                              {t.unassigned ? " / Unassigned" : ""}
                            </small>
                          </span>
                          <time
                            dateTime={t.due}
                            className={Date.parse(t.due) < now ? "late" : "due"}
                          >
                            {Date.parse(t.due) < now ? "Overdue" : "Due"} \u00b7{" "}
                            {day(t.due)}
                          </time>
                        </div>
                      ))}
                    </section>
                    <section className="card">
                      {cap("Budget outlook", 4, "Details")}
                      <div className="line">
                        <span>Projected cost</span>
                        <b>{money(s.projected_paise)}</b>
                      </div>
                      {s.budget_paise ? (
                        <>
                          {meter(s.projected_paise, s.budget_paise)}
                          <div className="line">
                            <span>Budget \u00b7 {money(s.budget_paise)}</span>
                            <b className={over > 0 ? "late" : ""}>
                              {money(Math.abs(over))}{" "}
                              {over > 0 ? "over" : "left"}
                            </b>
                          </div>
                        </>
                      ) : (
                        <p className="empty">No budget set.</p>
                      )}
                    </section>
                    {team && (
                      <section className="card">
                        {cap("Planning team", 6, "Manage")}
                        <div className="line">
                          <span>Active planners</span>
                          <b>{team.members.length}</b>
                        </div>
                        <div className="line">
                          <span>Pending invitations</span>
                          <b>{team.pending.length}</b>
                        </div>
                      </section>
                    )}
                  </div>
                </>
              )}
              {tab === 1 && (
                <EventList events={d.events} save={save} busy={busy} />
              )}
              {tab === 3 && tasks}
              {tab === 2 && (
                <Guests events={d.events} busy={busy} save={save} />
              )}
              {tab === 4 && (
                <Budget
                  vendors={d.vendors ?? []}
                  data={s}
                  events={d.events}
                  save={save}
                  busy={busy}
                />
              )}
              {tab === 5 && (
                <Vendors
                  vendors={d.vendors ?? []}
                  bills={s.bills ?? []}
                  events={d.events}
                  busy={busy}
                  save={save}
                />
              )}
              {tab === 6 && team && (
                <div className="columns">
                  <section className="card">
                    <h3>Invite a planner</h3>
                    <p className="muted">
                      They’ll see the invitation when they sign in with this
                      email. It expires in seven days.
                    </p>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const form = e.currentTarget;
                        if (
                          await save(
                            "member-invitations",
                            Object.fromEntries(new FormData(form)),
                          )
                        )
                          form.reset();
                      }}
                    >
                      <label>
                        Email address
                        <input required name="email" type="email" />
                      </label>
                      <label>
                        Team role
                        <select name="role">
                          {Object.entries(roles)
                            .filter(([k]) => k !== "admin" || team.partner_open)
                            .map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                        </select>
                      </label>
                      <button className="primary submit" disabled={busy}>
                        Invite planner
                      </button>
                    </form>
                  </section>
                  <section className="card">
                    <h3>Planning team</h3>
                    {team.members.map((m) => (
                      <div className="inviteItem" key={m.id}>
                        <b>{m.email}</b>
                        {roles[m.role]}
                        {m.removable && (
                          <button
                            disabled={busy}
                            className="link"
                            onClick={() => {
                              if (confirm("Remove access for " + m.email + "?"))
                                save("members/" + m.id, {}, "DELETE");
                            }}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    ))}
                    {team.pending.length > 0 && (
                      <h3 className="subheading">Pending invitations</h3>
                    )}
                    {team.pending.map((m) => (
                      <div className="inviteItem" key={m.id}>
                        <b>{m.email}</b>
                        {roles[m.role]}
                        <button
                          className="link"
                          disabled={busy}
                          onClick={() =>
                            save("member-invitations/" + m.id + "/revoke")
                          }
                        >
                          Revoke
                        </button>
                      </div>
                    ))}
                  </section>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
