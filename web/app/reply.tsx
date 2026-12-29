import { useState } from "react";
export type Attendance = {
  id?: string;
  event: string;
  name: string;
  date: string;
  venue: string;
  version: number;
  limit: number;
  adults: number;
  children: number;
  status: string;
};
export type Family = {
  name: string;
  adults: number;
  children: number;
  replies: Attendance[];
};
export function Reply({
  row,
  family,
  submit,
}: {
  row: Attendance;
  family: Family;
  submit: (body: unknown) => Promise<boolean>;
}) {
  const [status, setStatus] = useState(row.status);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const attending = status === "accepted";
  const adults = Math.min(family.adults, row.limit);
  return (
    <form
      className="replyBox"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const a = Number(form.get("adults")),
          c = Number(form.get("children"));
        if (attending && (a + c < 1 || a + c > row.limit)) {
          setError("Choose between 1 and " + row.limit + " guests.");
          return;
        }
        setBusy(true);
        setError("");
        try {
          await submit({
            status,
            adults: a,
            children: c,
            version: row.version,
          });
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h3>{row.name}</h3>
      <p>
        {new Date(row.date).toLocaleString("en-IN", {
          dateStyle: "medium",
          timeStyle: "short",
          timeZone: "Asia/Kolkata",
        })}{" "}
        IST ? {row.venue}
      </p>
      <p className="muted">
        Up to {row.limit} ? Current reply: {row.status}
        {row.status === "accepted"
          ? " (" + (row.adults + row.children) + ")"
          : ""}
      </p>
      <label>
        RSVP
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="pending">Pending</option>
          <option value="accepted">Attending</option>
          <option value="declined">Unable to attend</option>
        </select>
      </label>
      {attending && (
        <div className="pair">
          <label>
            Adults
            <input
              type="number"
              required
              min={0}
              max={adults}
              name="adults"
              defaultValue={row.status === "accepted" ? row.adults : adults}
            />
          </label>
          <label>
            Children
            <input
              type="number"
              required
              min={0}
              max={Math.min(row.limit, family.children)}
              name="children"
              defaultValue={
                row.status === "accepted"
                  ? row.children
                  : Math.min(family.children, row.limit - adults)
              }
            />
          </label>
        </div>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button disabled={busy} className="primary small">
        {busy ? "Saving?" : "Save reply"}
      </button>
    </form>
  );
}
