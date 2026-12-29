import { useState } from "react";
import { Icon } from "../shared";

const states = {
  todo: "To do",
  in_progress: "In progress",
  completed: "Completed",
};
export type Task = {
  id: string;
  title: string;
  description: string;
  owner: string | null;
  event: string | null;
  priority: "low" | "medium" | "high";
  due: string;
  status: keyof typeof states;
  revision: number;
  unassigned: boolean;
};
type Props = {
  items: Task[];
  events: { id: string; name: string }[];
  members?: { id: string; email: string }[];
  email: string;
  busy: boolean;
  now: number;
  save: (path: string, body: unknown, method?: string) => Promise<boolean>;
};
const ist = { timeZone: "Asia/Kolkata" };
const deadline = new Intl.DateTimeFormat("en-IN", {
  ...ist,
  dateStyle: "medium",
  timeStyle: "short",
});
const day = new Intl.DateTimeFormat("sv-SE", ist);
const time = new Intl.DateTimeFormat("en-GB", {
  ...ist,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export default function Tasks({
  items,
  events,
  members,
  email,
  busy,
  now,
  save,
}: Props) {
  const [filter, setFilter] = useState("Open");
  const [scope, setScope] = useState("");
  const [editor, setEditor] = useState<Task | "new">();
  const [message, setMessage] = useState("");
  const me = members?.find((m) => m.email === email)?.id;
  const done = items.filter((t) => t.status === "completed").length;
  const visible = items.filter(
    (t) =>
      (!scope || t.event === scope) &&
      (filter === "All" ||
        (filter === "Mine" && t.owner === me) ||
        (filter === "Open" && t.status !== "completed") ||
        (filter === "Unassigned" && t.unassigned) ||
        (filter === "Completed" && t.status === "completed")),
  );
  if (editor && members) {
    const task = editor === "new" ? undefined : editor;
    const due = task ? new Date(task.due) : null;
    const owner = task ? members.find((m) => m.id === task.owner)?.id : me;
    return (
      <section className="card ceremonyForm taskEditor">
        <div className="cap">
          <h3>{task ? "Edit task" : "Add task"}</h3>
          <button
            className="link"
            disabled={busy}
            onClick={() => setEditor(undefined)}
          >
            Back to tasks
          </button>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const body = {
              title: f.get("title"),
              description: f.get("description"),
              owner: f.get("owner"),
              priority: f.get("priority"),
              event: f.get("event") || null,
              due: f.get("day") + "T" + f.get("time") + ":00+05:30",
              revision: task?.revision,
            };
            if (
              await save(
                task ? "tasks/" + task.id : "tasks",
                body,
                task ? "PATCH" : "POST",
              )
            ) {
              setEditor(undefined);
              setScope("");
              setFilter(task?.status === "completed" ? "Completed" : "Open");
              setMessage(task ? "Task updated." : "Task added.");
            }
          }}
        >
          <label>
            Task title
            <input
              autoFocus
              required
              name="title"
              maxLength={120}
              defaultValue={task?.title}
              placeholder="e.g. Confirm the Haldi menu"
            />
          </label>
          <label>
            Assigned to
            <select name="owner" required defaultValue={owner || ""}>
              <option value="">Choose a planner</option>
              {members.map((m) => (
                <option value={m.id} key={m.id}>
                  {m.email}
                  {m.id === me ? " (you)" : ""}
                </option>
              ))}
            </select>
          </label>
          <div className="pair">
            <label>
              Ceremony
              <select name="event" defaultValue={task?.event || ""}>
                <option value="">General wedding task</option>
                {events.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Priority
              <select name="priority" defaultValue={task?.priority || "medium"}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </label>
          </div>
          <div className="pair">
            <label>
              Due date
              <input
                required
                type="date"
                name="day"
                min="2000-01-01"
                max="2100-12-31"
                defaultValue={due ? day.format(due) : ""}
              />
            </label>
            <label>
              Due time (IST)
              <input
                required
                type="time"
                name="time"
                defaultValue={due ? time.format(due) : "18:00"}
              />
            </label>
          </div>
          <label>
            Notes (optional)
            <textarea
              name="description"
              rows={3}
              maxLength={1000}
              defaultValue={task?.description}
            />
          </label>
          <button className="primary submit" disabled={busy}>
            {task ? "Save changes" : "Save task"}
          </button>
        </form>
      </section>
    );
  }
  async function progress(t: Task, status: string) {
    setMessage("");
    if (
      await save("tasks/" + t.id, { revision: t.revision, status }, "PATCH")
    ) {
      setMessage(
        t.title +
          " " +
          (status === "cancelled"
            ? "cancelled."
            : status === "completed"
              ? "completed."
              : "updated."),
      );
    }
  }
  return (
    <section className="card workList">
      <div className="cap">
        <h3>{members ? "Tasks" : "My work"}</h3>
        {members && (
          <button className="primary small" onClick={() => setEditor("new")}>
            <Icon name="plus" />
            Add task
          </button>
        )}
      </div>
      <p className="muted">
        {done} of {items.length} completed
      </p>
      <div className="workFilters">
        {[
          "Open",
          ...(members ? ["Mine", "Unassigned"] : []),
          "Completed",
          "All",
        ].map((f) => (
          <button
            key={f}
            aria-pressed={f === filter}
            onClick={() => setFilter(f)}
          >
            {f}
          </button>
        ))}
        {members && (
          <select
            aria-label="Filter tasks by ceremony"
            value={scope}
            onChange={(e) => setScope(e.target.value)}
          >
            <option value="">All ceremonies</option>
            {events.map((e) => (
              <option value={e.id} key={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        )}
      </div>
      {message && <p role="status">{message}</p>}
      {!visible.length && (
        <p className="empty">
          {items.length
            ? "No tasks match this view."
            : members
              ? "Add a task to start sharing responsibilities."
              : "No tasks assigned yet."}
        </p>
      )}
      {visible.map((t) => {
        const isLate = t.status !== "completed" && Date.parse(t.due) < now;
        const owner = members?.find((m) => m.id === t.owner);
        const event = events.find((e) => e.id === t.event);
        return (
          <details key={t.id} className="workItem">
            <summary>
              <strong>{t.title}</strong>
              <span className={"priority " + t.priority}>{t.priority}</span>
              <span className="workMeta">
                {states[t.status]} &middot;{" "}
                {t.unassigned
                  ? "Unassigned"
                  : !members || owner?.id === me
                    ? "You"
                    : owner?.email || "Former planner"}
                {event ? " / " + event.name : ""}
              </span>
              <time className={isLate ? "workLate" : ""} dateTime={t.due}>
                {isLate ? "Overdue" : "Due"} &middot;{" "}
                {deadline.format(new Date(t.due))} IST
              </time>
            </summary>
            {t.description && <p>{t.description}</p>}
            <div className="workActions">
              <label>
                Status
                <select
                  value={t.status}
                  disabled={busy}
                  onChange={(e) => progress(t, e.target.value)}
                >
                  {Object.entries(states).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              {members && (
                <>
                  <button
                    className="link"
                    disabled={busy}
                    onClick={() => setEditor(t)}
                  >
                    {t.unassigned ? "Assign task" : "Edit task"}
                  </button>
                  <button
                    className="link danger"
                    disabled={busy}
                    onClick={() => {
                      if (
                        confirm(
                          "Cancel " +
                            t.title +
                            "? It will be removed from task totals.",
                        )
                      )
                        void progress(t, "cancelled");
                    }}
                  >
                    Cancel task
                  </button>
                </>
              )}
            </div>
          </details>
        );
      })}
    </section>
  );
}
