"use client";
import { useEffect, useRef, useState } from "react";
import Profile from "./profile";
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
  day: string;
  city: string;
  unread: number;
  couple: { partner1_name: string; partner2_name: string };
  events: {
    id: string;
    name: string;
    date: string;
    venue: string;
    confirmed?: number;
    pending?: number;
  }[];
  tasks: { title: string; due: string; status: string; unassigned: boolean }[];
  team?: { members: Person[]; pending: Person[]; partner_open: boolean };
  households?: string[];
  summary?: {
    budget_paise: number;
    committed_paise: number;
    balance_paise: number;
    paid_paise: number;
    projected_paise: number;
    wedding_guests: number;
    total_tasks: number;
    completed_tasks: number;
  };
};
type Data = Setup | Plan;
type Save = (path: string, body?: unknown, method?: string) => Promise<boolean>;
const tabs = ["Overview", "Events", "Guests", "Tasks", "Budget"];
const icons = ["home", "calendar", "guests", "tasks", "wallet"];
const day = (s: string) =>
  new Date(s).toLocaleDateString("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
const money = (n: number) => "₹" + (n / 100).toLocaleString("en-IN");

export default function Dashboard() {
  const [data, setData] = useState<Data>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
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
      void load();
    }
    function restore(e: PageTransitionEvent) {
      if (e.persisted) location.reload();
    }
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("pagehide", clear);
    window.addEventListener("pageshow", restore);
    return () => {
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
      <Profile />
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
  const days = Math.round(
    (Date.parse(
      new Date(d.day).toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" }),
    ) -
      Date.parse(
        new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" }),
      )) /
      86400000,
  );
  function select(i: number) {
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
    <section className="card">
      <div className="cap">
        <h3>{s ? "Tasks" : "My work"}</h3>
      </div>
      {!d.tasks.length && <p className="empty">No tasks yet.</p>}
      {d.tasks.map((t, i) => (
        <div key={i} className="row">
          <span className="mainCell">
            <b>{t.title}</b>
            <small>
              {t.unassigned ? "Unassigned · " : ""}
              {
                (
                  {
                    todo: "To do",
                    in_progress: "In progress",
                    completed: "Completed",
                  } as Record<string, string>
                )[t.status]
              }
            </small>
          </span>
          <span
            className={
              t.status !== "completed" && Date.parse(t.due) < Date.now()
                ? "late"
                : "due"
            }
          >
            {day(t.due)}
          </span>
        </div>
      ))}
    </section>
  );
  return (
    <div
      className={"dashboard " + (!s ? "helper" : "")}
      onKeyDown={(e) => {
        if (e.key === "Escape") setMenu(false);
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
            <button
              className="profile tool"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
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
                  <button onClick={() => select(5)}>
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
              {day(d.day)}
            </span>
            <span>
              <Icon name="pin" />
              {d.city}
            </span>
            <span>
              <Icon name="heart" />
              {days > 0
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
        onClick={() => setMenu(false)}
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
              <button className="primary small" onClick={() => select(5)}>
                <Icon name="plus" />
                Invite
              </button>
            )}
          </div>
          {!s ? (
            <div className="columns">
              {tasks}
              {events}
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
                      money(s.balance_paise),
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
                              "Still due",
                            ][i]
                          }
                        </span>
                        <strong>{n}</strong>
                        <span className="statNote">
                          {
                            [
                              "Ceremonies",
                              "Confirmed people",
                              "Completed",
                              "Booked costs",
                            ][i]
                          }
                        </span>
                      </button>
                    ))}
                  </div>
                  <div className="columns">
                    {events}
                    {tasks}
                  </div>
                </>
              )}
              {tab === 1 && events}
              {tab === 3 && tasks}
              {tab === 2 && (
                <div className="columns">
                  <section className="card">
                    <h3>Households</h3>
                    {d.households?.length ? (
                      d.households.map((n, i) => (
                        <div key={i} className="line">
                          {n}
                        </div>
                      ))
                    ) : (
                      <p className="empty">No households yet.</p>
                    )}
                  </section>
                  {events}
                </div>
              )}
              {tab === 4 && (
                <section className="card">
                  {[
                    s.budget_paise,
                    s.committed_paise,
                    s.paid_paise,
                    s.balance_paise,
                    s.projected_paise,
                  ].map((n, i) => (
                    <div key={i} className="line">
                      <span>
                        {
                          [
                            "Wedding budget",
                            "Committed",
                            "Paid",
                            "Still due",
                            "Projected",
                          ][i]
                        }
                      </span>
                      <b>{money(n)}</b>
                    </div>
                  ))}
                </section>
              )}
              {tab === 5 && team && (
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
