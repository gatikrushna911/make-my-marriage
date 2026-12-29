import { useState } from "react";
import { Icon } from "../shared";

export type Ceremony = {
  id: string;
  name: string;
  date: string;
  venue: string;
  description: string;
  revision: number;
  confirmed?: number;
  pending?: number;
};
type Props = {
  events: Ceremony[];
  busy: boolean;
  save: (path: string, body: unknown, method?: string) => Promise<boolean>;
};
const ist = { timeZone: "Asia/Kolkata" };
const dateLabel = new Intl.DateTimeFormat("en-GB", {
  ...ist,
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const clock = new Intl.DateTimeFormat("en-GB", {
  ...ist,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const localDay = new Intl.DateTimeFormat("sv-SE", ist);

export default function EventList({ events, busy, save }: Props) {
  const [editor, setEditor] = useState<Ceremony | "new" | null>(null);
  const [message, setMessage] = useState("");
  const existing = editor === "new" ? null : editor;
  const base = existing || events.find((e) => e.name === "Wedding");
  const date = base ? new Date(base.date) : new Date();
  function open(item: Ceremony | "new" | null) {
    setEditor(item);
    setMessage("");
  }
  async function cancel(item: Ceremony) {
    if (
      !window.confirm(
        "Cancel " +
          item.name +
          "? It will be removed from the active schedule. Other ceremonies will stay unchanged.",
      )
    )
      return;
    if (
      await save(
        "events/" + item.id,
        { status: "cancelled", revision: item.revision },
        "PATCH",
      )
    )
      setMessage(item.name + " cancelled.");
  }
  if (editor)
    return (
      <section className="card ceremonyForm">
        <div className="cap">
          <h3>{existing ? "Edit event" : "Add event"}</h3>
          <button disabled={busy} className="link" onClick={() => open(null)}>
            Back to events
          </button>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const fields = new FormData(e.currentTarget);
            const body = {
              name: fields.get("name"),
              venue: fields.get("venue"),
              date: fields.get("day") + "T" + fields.get("time") + ":00+05:30",
              description: fields.get("description"),
            };
            const ok = existing
              ? await save(
                  "events/" + existing.id,
                  { ...body, revision: existing.revision },
                  "PATCH",
                )
              : await save("events", body);
            if (ok) {
              setEditor(null);
              setMessage(existing ? "Event updated." : "Event added.");
            }
          }}
        >
          <label>
            Event name
            <input
              autoFocus
              name="name"
              required
              maxLength={60}
              readOnly={existing?.name === "Wedding"}
              defaultValue={existing?.name}
              placeholder="e.g. Welcome dinner"
              list="ceremonies"
            />
          </label>
          <datalist id="ceremonies">
            {["Haldi", "Mehndi", "Sangeet", "Reception"].map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
          <div className="pair">
            <label>
              Event date
              <input
                type="date"
                name="day"
                min="2000-01-01"
                max="2100-12-31"
                defaultValue={localDay.format(date)}
                required
              />
            </label>
            <label>
              Start time (IST)
              <input
                type="time"
                name="time"
                required
                defaultValue={existing ? clock.format(date) : ""}
              />
            </label>
          </div>
          {existing?.name === "Wedding" && (
            <p className="muted">
              Changing this date also updates your wedding countdown. Other
              events keep their dates.
            </p>
          )}
          <label>
            Venue
            <input
              name="venue"
              required
              maxLength={120}
              defaultValue={existing?.venue}
              placeholder="e.g. Garden terrace"
            />
          </label>
          <label>
            Notes (optional)
            <textarea
              name="description"
              rows={3}
              maxLength={500}
              defaultValue={existing?.description}
              placeholder="Details for the planning team"
            />
          </label>
          <button className="primary submit" disabled={busy}>
            {busy ? "Saving?" : existing ? "Save changes" : "Save event"}
          </button>
        </form>
      </section>
    );
  return (
    <section className="card ceremonyList">
      <div className="cap">
        <h3>Celebrations</h3>
        <button
          className="primary small"
          disabled={busy}
          onClick={() => open("new")}
        >
          <Icon name="plus" />
          Add event
        </button>
      </div>
      {message && <p role="status">{message}</p>}
      {!events.length && (
        <p className="empty">Add your first ceremony to start the schedule.</p>
      )}
      {events.map((item) => {
        const start = new Date(item.date);
        return (
          <article className="row eventRow" key={item.id}>
            <time className="dateTile" dateTime={item.date}>
              <b>
                {start.toLocaleDateString("en-GB", { ...ist, day: "2-digit" })}
              </b>
              <small>
                {start.toLocaleDateString("en-GB", { ...ist, month: "short" })}
              </small>
            </time>
            <div className="mainCell">
              <b>{item.name}</b>
              <small>
                {dateLabel.format(start)} ? {clock.format(start)} IST
              </small>
              <small>{item.venue}</small>
              {item.description && <p>{item.description}</p>}
              <small>
                {item.confirmed} confirmed ? {item.pending} pending
              </small>
            </div>
            <div className="ceremonyActions">
              <button
                className="link"
                disabled={busy}
                aria-label={"Edit " + item.name}
                onClick={() => open(item)}
              >
                Edit
              </button>
              {item.name !== "Wedding" && (
                <button
                  className="link danger"
                  disabled={busy}
                  aria-label={"Cancel " + item.name}
                  onClick={() => cancel(item)}
                >
                  Cancel event
                </button>
              )}
            </div>
          </article>
        );
      })}
    </section>
  );
}
