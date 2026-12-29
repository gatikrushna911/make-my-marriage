import { Icon } from "../shared";
import { money } from "./budget";

export type Reminder = {
  id: string;
  read: boolean;
  title: string;
  detail: string | number;
  kind:
    | "overdue"
    | "due"
    | "event"
    | "balance"
    | "pending"
    | "overrun"
    | "unassigned";
  target: "tasks" | "events" | "guests" | "budget";
};
function detail(n: Reminder) {
  switch (n.kind) {
    case "balance":
      return money(Number(n.detail)) + " outstanding";
    case "overrun":
      return money(Number(n.detail)) + " above budget";
    case "pending":
      return n.detail + " pending RSVP" + (n.detail === 1 ? "" : "s");
    case "due":
    case "event":
      return (
        (n.kind === "due" ? "Due " : "") +
        new Date(n.detail).toLocaleString("en-IN", {
          dateStyle: "medium",
          timeStyle: "short",
          timeZone: "Asia/Kolkata",
        }) +
        " IST"
      );
    default:
      return n.detail;
  }
}
type Props = {
  open: boolean;
  toggle: () => void;
  items: Reminder[];
  busy: boolean;
  save: (path: string, body: unknown) => Promise<boolean>;
  go: (target: Reminder["target"]) => void;
};
export default function ReminderBell({
  open,
  toggle,
  items = [],
  busy,
  save,
  go,
}: Props) {
  const unread = items.filter((n) => !n.read);
  const mark = (notes: Reminder[]) =>
    save("notifications/read", { ids: notes.map((n) => n.id) });
  return (
    <>
      <button
        className="bell tool"
        aria-label="Planning reminders"
        aria-expanded={open}
        aria-describedby="unread-count"
        onClick={toggle}
      >
        <Icon name="bell" />
        <span
          id="unread-count"
          className={unread.length ? "bellCount" : "bellEmpty"}
        >
          {unread.length > 99 ? "99+" : unread.length}
          <span className="bellEmpty"> unread reminders</span>
        </span>
      </button>
      {open && (
        <section aria-label="Reminders" className="popover bell reminderPanel">
          <div className="reminderHead">
            <strong>Reminders</strong>
            <button
              className="link"
              onClick={toggle}
              aria-label="Close reminders"
            >
              Close
            </button>
          </div>
          <div className="reminderHead">
            <span className="muted" role="status">
              {unread.length} unread
            </span>
            {unread.length > 0 && (
              <button
                className="link"
                disabled={busy}
                onClick={() => mark(unread)}
              >
                Mark all as read
              </button>
            )}
          </div>
          {!items.length && <p className="empty">You're all caught up.</p>}
          {[...unread, ...items.filter((n) => n.read)].map((n) => (
            <div
              key={n.id}
              className={"reminderRow" + (n.read ? "" : " fresh")}
            >
              <button
                className="reminderOpen"
                disabled={busy}
                onClick={() => {
                  if (!n.read) void mark([n]);
                  go(n.target);
                }}
              >
                <span>{n.title}</span>
                <small>{detail(n)}</small>
              </button>
              {!n.read && (
                <button
                  className="link reminderCheck"
                  disabled={busy}
                  title="Mark as read"
                  aria-label={"Mark as read: " + n.title}
                  onClick={() => mark([n])}
                >
                  &#10003;
                </button>
              )}
            </div>
          ))}
        </section>
      )}
    </>
  );
}
