import { useState } from "react";
import { Icon } from "../shared";
import { money, amount, paid, Expense, type Bill } from "./budget";
import type { Ceremony } from "./events";
const stages = {
  shortlisted: "Shortlisted",
  booked: "Booked",
  completed: "Completed",
  cancelled: "Cancelled",
};
export type Vendor = {
  id: string;
  name: string;
  category: string;
  phone: string;
  email: string;
  quote_paise: number | null;
  events: string[];
  status: keyof typeof stages;
  revision: number;
};
type Props = {
  vendors: Vendor[];
  bills: Bill[];
  events: Ceremony[];
  busy: boolean;
  save: (path: string, body: unknown, method?: string) => Promise<boolean>;
};
export default function Vendors({ vendors, bills, events, busy, save }: Props) {
  const [editor, setEditor] = useState<Vendor | "new">();
  const [category, setCategory] = useState("");
  const [event, setEvent] = useState("");
  const [status, setStatus] = useState("");
  const [message, notify] = useState("");
  const [billing, setBilling] = useState("");
  const categories = Array.from(new Set(vendors.map((v) => v.category))).sort();
  const rows = vendors
    .filter(
      (v) =>
        (!category || v.category === category) &&
        (!status || v.status === status) &&
        (!event || v.events.includes(event)),
    )
    .sort(
      (a, b) =>
        (a.quote_paise ?? Infinity) - (b.quote_paise ?? Infinity) ||
        a.name.localeCompare(b.name),
    );
  if (editor) {
    const v = editor === "new" ? undefined : editor;
    return (
      <section className="card ceremonyForm vendorForm">
        <div className="cap">
          <h3>{v ? "Edit vendor" : "Add vendor"}</h3>
          <button
            className="link"
            disabled={busy}
            onClick={() => setEditor(undefined)}
          >
            Back to vendors
          </button>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (
              f.get("status") === "cancelled" &&
              v?.status !== "cancelled" &&
              !confirm(
                "Remove ceremony assignments? Existing bills and payments will remain in Budget.",
              )
            )
              return;
            if (
              await save(
                v ? "vendors/" + v.id : "vendors",
                {
                  name: f.get("name"),
                  category: f.get("category"),
                  phone: f.get("phone"),
                  email: f.get("email") || null,
                  status: f.get("status"),
                  quote_paise: f.get("amount") ? amount(f) : null,
                  events: f.getAll("events"),
                  revision: v?.revision,
                },
                v ? "PATCH" : "POST",
              )
            ) {
              setEditor(undefined);
              setCategory("");
              setEvent("");
              setStatus("");
              setBilling("");
              notify(v ? "Vendor updated." : "Vendor added.");
            }
          }}
        >
          <label>
            Vendor name
            <input
              autoFocus
              name="name"
              required
              maxLength={100}
              defaultValue={v?.name}
            />
          </label>
          <div className="pair">
            <label>
              Category
              <input
                required
                name="category"
                list="vendorCategories"
                maxLength={60}
                defaultValue={v?.category}
                placeholder="e.g. Photography"
              />
            </label>
            <datalist id="vendorCategories">
              {Array.from(
                new Set([
                  ...categories,
                  "Venue",
                  "Decor",
                  "Photography",
                  "Catering",
                  "Music",
                  "Travel",
                  "Makeup",
                ]),
              ).map((c) => (
                <option value={c} key={c} />
              ))}
            </datalist>
            <label>
              Booking status
              <select name="status" defaultValue={v?.status ?? "shortlisted"}>
                {Object.entries(stages).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="pair">
            <label>
              Phone (optional)
              <input
                type="tel"
                name="phone"
                maxLength={32}
                defaultValue={v?.phone}
              />
            </label>
            <label>
              Email (optional)
              <input type="email" name="email" defaultValue={v?.email} />
            </label>
          </div>
          <label>
            Quote (INR, optional)
            <input
              name="amount"
              inputMode="decimal"
              pattern="[0-9]{1,8}([.][0-9]{1,2})?"
              placeholder="0.00"
              defaultValue={v?.quote_paise != null ? v.quote_paise / 100 : ""}
            />
          </label>
          <p className="muted">
            A quote does not change your budget. Add an expense once you agree
            on a price.
          </p>
          <fieldset>
            <legend>Ceremonies</legend>
            {events.map((e) => (
              <label key={e.id}>
                <input
                  type="checkbox"
                  value={e.id}
                  defaultChecked={v?.events.includes(e.id)}
                  name="events"
                />
                {e.name}
              </label>
            ))}
          </fieldset>
          <button disabled={busy} className="primary submit">
            Save vendor
          </button>
        </form>
      </section>
    );
  }
  return (
    <section className="card suppliers">
      <div className="cap">
        <h3>Compare quotes</h3>
        <button className="primary small" onClick={() => setEditor("new")}>
          <Icon name="plus" />
          Add vendor
        </button>
      </div>
      <div className="vendorFilters">
        <select
          aria-label="Vendor category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select
          aria-label="Booking status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">All statuses</option>
          {Object.entries(stages).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="Vendor ceremony"
          value={event}
          onChange={(e) => setEvent(e.target.value)}
        >
          <option value="">All ceremonies</option>
          {events.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
      </div>
      {message && (
        <p role="status" className="costMessage">
          {message}
        </p>
      )}
      <p className="muted">
        {rows.length
          ? "Lowest quote first. Open a vendor for contact details and payments."
          : vendors.length
            ? "No vendors match these filters."
            : "Add your first vendor to compare quotes and track bookings."}
      </p>
      {rows.map((v) => {
        const linked = bills.filter((b) => b.vendor === v.id);
        const booked = linked.reduce((sum, b) => sum + b.amount_paise, 0);
        const deposits = linked.reduce((sum, b) => sum + paid(b), 0);
        const assigned = events.filter((e) => v.events.includes(e.id));
        return (
          <details className="supplier" key={v.id}>
            <summary>
              <strong>{v.name}</strong>{" "}
              <span className={"vendorStage " + v.status}>
                {stages[v.status]}
              </span>
              <span className="quote">
                {v.quote_paise == null ? "No quote" : money(v.quote_paise)}
              </span>
              <span className="workMeta">
                {v.category} &middot;{" "}
                {assigned.map((e) => e.name).join(", ") ||
                  "No ceremonies assigned"}
              </span>
            </summary>
            <div className="vendorActions">
              {v.phone && <span>{v.phone}</span>}
              {v.email && <span>{v.email}</span>}
              <button className="link" onClick={() => setEditor(v)}>
                Edit vendor
              </button>
            </div>
            <div className="vendorTotals">
              <span>
                Committed <b>{money(booked)}</b>
              </span>
              <span>
                Paid <b>{money(deposits)}</b>
              </span>
              <span>
                Still due <b>{money(booked - deposits)}</b>
              </span>
            </div>
            {v.status === "shortlisted" && (
              <p className="muted">Set the status to Booked to record costs.</p>
            )}
            {["booked", "completed"].includes(v.status) && (
              <>
                {billing === v.id ? (
                  <form
                    className="vendorBill"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      if (
                        await save("expenses", {
                          name: f.get("name"),
                          category: v.category,
                          kind: f.get("kind"),
                          event: f.get("event") || null,
                          vendor: v.id,
                          amount_paise: amount(f),
                          expense_date: new Date().toLocaleDateString("sv-SE", {
                            timeZone: "Asia/Kolkata",
                          }),
                        })
                      ) {
                        setBilling("");
                        notify("Expense saved in Budget.");
                      }
                    }}
                  >
                    <label>
                      Expense name
                      <input
                        name="name"
                        required
                        maxLength={100}
                        defaultValue={v.name}
                      />
                    </label>
                    <label>
                      Agreed amount (INR)
                      <input
                        name="amount"
                        required
                        inputMode="decimal"
                        pattern="[0-9]{1,8}([.][0-9]{1,2})?"
                        defaultValue={
                          !linked.length && v.quote_paise != null
                            ? v.quote_paise / 100
                            : ""
                        }
                      />
                    </label>
                    <label>
                      Coverage
                      <select name="event">
                        <option value="">Package / whole wedding</option>
                        {assigned.map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Expense type
                      <select name="kind">
                        <option value="standard">Standard expense</option>
                        <option value="meal_bill">
                          Confirmed meal bill (one ceremony)
                        </option>
                      </select>
                    </label>
                    <button className="primary small" disabled={busy}>
                      Save expense
                    </button>
                    <button
                      type="button"
                      className="link"
                      disabled={busy}
                      onClick={() => setBilling("")}
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <button className="link" onClick={() => setBilling(v.id)}>
                    Add expense
                  </button>
                )}
                <p className="muted">
                  Already recorded this cost? Open the expense in Budget and
                  choose Linked vendor.
                </p>
              </>
            )}
            {linked.map((b) => (
              <Expense
                key={b.id}
                bill={b}
                event={events.find((e) => e.id === b.event)?.name}
                busy={busy}
                save={save}
                notify={notify}
              />
            ))}
          </details>
        );
      })}
    </section>
  );
}
