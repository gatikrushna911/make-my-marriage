import { useEffect, useState } from "react";
import { api } from "../shared";
import { Reply, type Family } from "../reply";
import type { Ceremony } from "./events";
type Guest = Family & { id: string; revision: number; side: string };
type Props = {
  events: Ceremony[];
  busy: boolean;
  save: (path: string, body: unknown, method?: string) => Promise<boolean>;
};
export default function Guests({ events, busy, save }: Props) {
  const [preview, setPreview] =
    useState<{ name: string; events: string[] }[]>();
  const [list, setList] = useState<Guest[]>();
  const [error, setError] = useState("");
  const [edit, setEdit] = useState<Guest | "new">();
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const [link, setLink] = useState({ id: "", url: "" });
  const [message, setMessage] = useState("");
  const [working, setWorking] = useState(false);
  useEffect(() => {
    setPreview(undefined);
    let active = true;
    api<Guest[]>("households")
      .then((rows) => {
        if (active) {
          setList(rows);
          setError("");
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [events]);
  async function share(g: Guest, issue: boolean) {
    if (
      !confirm(
        issue
          ? "Create a private link valid for 30 days? Any previous link for this household will stop working."
          : "Revoke this household?s RSVP link?",
      )
    )
      return;
    setWorking(true);
    setError("");
    setMessage("");
    setLink({ id: "", url: "" });
    try {
      const result = await api<{ token?: string }>(
        "households/" + g.id + "/link",
        {},
        issue ? "POST" : "DELETE",
      );
      if (result.token)
        setLink({ id: g.id, url: location.origin + "/rsvp#" + result.token });
      else setMessage("Link revoked.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setWorking(false);
    }
  }
  if (edit) {
    const g = edit === "new" ? undefined : edit;
    return (
      <section className="card ceremonyForm">
        <div className="cap">
          <h3>{g ? "Edit household" : "Add household"}</h3>
          <button
            className="link"
            disabled={busy}
            onClick={() => setEdit(undefined)}
          >
            Back to guests
          </button>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            const selected = form.getAll("event").map(String);
            if (
              g?.replies.some((r) => !selected.includes(r.event)) &&
              !confirm(
                "Withdraw unchecked invitations? These replies will no longer count.",
              )
            )
              return;
            const invitations = Object.fromEntries(
              selected.map((id) => [id, Number(form.get(id))]),
            );
            if (
              await save(
                g ? "households/" + g.id : "households",
                {
                  name: form.get("name"),
                  side: form.get("side"),
                  adults: Number(form.get("adults")),
                  children: Number(form.get("children")),
                  invitations,
                  revision: g?.revision,
                },
                g ? "PATCH" : "POST",
              )
            ) {
              setEdit(undefined);
              setMessage("Household saved.");
              setFilter("");
              setSearch("");
            }
          }}
        >
          <label>
            Household name
            <input
              required
              name="name"
              maxLength={90}
              defaultValue={g?.name}
              placeholder="e.g. Sharma family"
            />
          </label>
          <label>
            Family side
            <select name="side" defaultValue={g?.side || "both"}>
              <option value="both">Both</option>
              <option value="bride">Bride</option>
              <option value="groom">Groom</option>
              <option value="other">Other</option>
            </select>
          </label>
          <div className="pair">
            {["adults", "children"].map((n, i) => (
              <label key={n}>
                {i ? "Children" : "Adults"}
                <input
                  type="number"
                  name={n}
                  required
                  min={0}
                  max={999}
                  defaultValue={i ? (g?.children ?? 0) : (g?.adults ?? 1)}
                />
              </label>
            ))}
          </div>
          <h3>Invitations</h3>
          <p className="muted">
            Select ceremonies and set a maximum number of guests for each.
          </p>
          {events.map((item) => (
            <Choice
              key={item.id}
              event={item}
              limit={g?.replies.find((r) => r.event === item.id)?.limit}
            />
          ))}
          <button className="primary submit" disabled={busy}>
            Save household
          </button>
        </form>
      </section>
    );
  }
  const rows = list?.filter(
    (g) =>
      g.name.toLowerCase().includes(search.trim().toLowerCase()) &&
      (!filter || g.replies.some((r) => r.event === filter)),
  );
  return (
    <section className="card householdList">
      <div className="cap">
        <h3>Households</h3>
        <button className="primary small" onClick={() => setEdit("new")}>
          Add household
        </button>
      </div>
      <button
        className="link"
        disabled={working}
        onClick={async () => {
          if (preview) {
            setPreview(undefined);
            return;
          }
          setWorking(true);
          setError("");
          try {
            setPreview(
              await api<{ name: string; events: string[] }[]>(
                "campaigns/preview",
                {},
              ),
            );
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setWorking(false);
          }
        }}
      >
        {preview ? "Close preview" : "Preview RSVP reminders"}
      </button>
      {preview && (
        <section className="previewBox">
          <h3>Pending replies</h3>
          <p className="muted">
            {preview.length} {preview.length === 1 ? "household" : "households"}{" "}
            &middot; Preview only. No messages sent.
          </p>
          {preview.map((row, i) => (
            <div className="line" key={i}>
              <b>{row.name}</b>
              <span>{row.events.join(", ")}</span>
            </div>
          ))}
        </section>
      )}
      <div className="pair">
        <input
          aria-label="Find a household"
          placeholder="Find a household"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          aria-label="Filter by ceremony"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">All ceremonies</option>
          {events.map((e) => (
            <option value={e.id} key={e.id}>
              {e.name} ? {e.confirmed} confirmed ? {e.pending} pending
            </option>
          ))}
        </select>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      {!list && !error && <p>Loading households?</p>}
      {rows?.length === 0 && (
        <p className="empty">
          {list?.length
            ? "No matching households."
            : "Add your first household to invite guests."}
        </p>
      )}
      {rows?.map((g) => (
        <details key={g.id}>
          <summary>
            {g.name} ? {g.adults + g.children} people ?{" "}
            {
              g.replies.filter(
                (r) =>
                  r.status === "pending" && (!filter || r.event === filter),
              ).length
            }{" "}
            pending
          </summary>
          <p>
            {g.adults} adults ? {g.children} children ? {g.side}
          </p>
          <div className="houseActions">
            <button className="link" onClick={() => setEdit(g)}>
              Edit household
            </button>
            <button
              className="link"
              disabled={working || !g.replies.length}
              onClick={() => share(g, true)}
            >
              Create RSVP link
            </button>
            <button
              className="link danger"
              disabled={working}
              onClick={() => share(g, false)}
            >
              Revoke link
            </button>
          </div>
          {link.id === g.id && (
            <div>
              <label>
                Private RSVP link
                <input
                  readOnly
                  value={link.url}
                  onFocus={(e) => e.target.select()}
                />
              </label>
              <button
                className="link"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(link.url);
                    setMessage("Link copied.");
                  } catch {
                    setMessage("Select and copy the private link.");
                  }
                }}
              >
                Copy link
              </button>
              <p className="muted">
                Anyone with this link can reply for this household. Save it
                before leaving this screen.
              </p>
            </div>
          )}
          <div className="columns">
            {g.replies
              .filter((r) => !filter || r.event === filter)
              .map((r) => (
                <Reply
                  key={r.id + "-" + r.version}
                  family={g}
                  row={r}
                  submit={async (body) => {
                    const ok = await save("attendance/" + r.id, body, "PUT");
                    if (ok) setMessage("Reply saved for " + r.name + ".");
                    return ok;
                  }}
                />
              ))}
          </div>
        </details>
      ))}
    </section>
  );
}
function Choice({ event, limit }: { event: Ceremony; limit?: number }) {
  const [checked, setChecked] = useState(!!limit);
  return (
    <div className="inviteChoice">
      <label>
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => setChecked(e.target.checked)}
          name="event"
          value={event.id}
        />
        {event.name}
      </label>
      {checked && (
        <label>
          Maximum
          <input
            required
            type="number"
            min={1}
            max={999}
            name={event.id}
            defaultValue={limit ?? 1}
          />
        </label>
      )}
    </div>
  );
}
