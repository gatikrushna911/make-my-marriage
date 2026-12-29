import { useState, useRef } from "react";
import { Icon } from "../shared";
import type { Ceremony } from "./events";

import type { Vendor } from "./vendors";
export type Bill = {
  vendor: string | null;
  id: string;
  name: string;
  category: string;
  kind: string;
  event: string | null;
  expense_date: string;
  amount_paise: number;
  version: number;
  payments: { payment_id: string; amount_paise: number; paid_at: string }[];
};
export type Finances = {
  budget_paise: number;
  committed_paise: number;
  paid_paise: number;
  balance_paise: number;
  projected_paise: number;
  bills: Bill[];
  rates: Record<string, number>;
};
type Props = {
  vendors: Vendor[];
  data: Finances;
  events: Ceremony[];
  busy: boolean;
  save: (path: string, body: unknown, method?: string) => Promise<boolean>;
};
export const money = (n: number) =>
  "\u20b9" +
  (n / 100).toLocaleString("en-IN", {
    minimumFractionDigits: n % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  });
const ist = { timeZone: "Asia/Kolkata" };
const date = (value: string) =>
  new Date(value).toLocaleDateString("en-IN", { ...ist, dateStyle: "medium" });
export const paid = (b: Bill) =>
  b.payments.reduce((sum, p) => sum + p.amount_paise, 0);
export function amount(f: FormData) {
  const [whole, fraction = ""] = String(f.get("amount")).split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
function Amount({
  label,
  value,
  max = 9999999900,
  zero = false,
}: {
  label: string;
  value?: number;
  max?: number;
  zero?: boolean;
}) {
  return (
    <label>
      {label} (INR)
      <input
        required
        type="text"
        inputMode="decimal"
        pattern="[0-9]{1,8}([.][0-9]{1,2})?"
        title="Enter rupees with up to two decimal places, without commas"
        name="amount"
        defaultValue={value === undefined ? "" : value / 100}
        placeholder="0.00"
        onInput={(e) => e.currentTarget.setCustomValidity("")}
        onBlur={(e) => {
          const input = e.currentTarget;
          if (!input.value || input.validity.patternMismatch) return;
          const n = Math.round(Number(input.value) * 100);
          input.setCustomValidity(
            n > max
              ? "Amount cannot exceed " + money(max)
              : !zero && !n
                ? "Enter an amount above zero."
                : "",
          );
        }}
      />
    </label>
  );
}
function Difference({
  budget,
  cost,
  label,
}: {
  budget: number;
  cost: number;
  label: string;
}) {
  const delta = budget - cost;
  return (
    <div className="line">
      <span>{label}</span>
      <b className={delta < 0 ? "costOver" : ""}>
        {!budget
          ? "No budget set"
          : money(Math.abs(delta)) + (delta < 0 ? " over" : " left")}
      </b>
    </div>
  );
}
export default function Budget({
  vendors,
  data: d,
  events,
  busy,
  save,
}: Props) {
  const [editor, setEditor] = useState<"expense" | { budget: number }>();
  const [meal, setMeal] = useState(false);
  const [filter, setFilter] = useState("");
  const [message, setMessage] = useState("");
  const [unpaid, setUnpaid] = useState(false);
  const bills = d.bills ?? [];
  const rates = d.rates ?? {};
  const visible = bills.filter(
    (b) =>
      (!filter || b.event === filter) && (!unpaid || paid(b) < b.amount_paise),
  );
  const budget = d.budget_paise;
  const booked = d.committed_paise;
  const forecast = d.projected_paise;
  const covered = (id: string) =>
    bills.some((b) => b.kind === "meal_bill" && b.event === id);
  function close(text = "") {
    setEditor(undefined);
    setMeal(false);
    setMessage(text);
  }
  if (editor)
    return (
      <section className="card ceremonyForm costForm">
        <div className="cap">
          <h3>{editor === "expense" ? "Add expense" : "Edit budget"}</h3>
          <button className="link" disabled={busy} onClick={() => close()}>
            Back to budget
          </button>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (editor !== "expense") {
              if (
                await save(
                  "budget",
                  { budget_paise: amount(f), expected_paise: editor.budget },
                  "PATCH",
                )
              )
                close("Budget updated.");
              return;
            }
            if (
              await save("expenses", {
                name: f.get("name"),
                category: meal ? "Catering" : f.get("category"),
                kind: meal ? "meal_bill" : "standard",
                event: f.get("event") || null,
                amount_paise: amount(f),
                vendor: f.get("vendor") || null,
                expense_date: f.get("date"),
              })
            ) {
              setFilter("");
              setUnpaid(false);
              close("Expense added.");
            }
          }}
        >
          {editor === "expense" ? (
            <>
              <label>
                Expense or vendor name
                <input
                  name="name"
                  required
                  maxLength={100}
                  placeholder="e.g. Lotus Garden venue hire"
                />
              </label>
              {vendors.some(eligible) && (
                <label>
                  Vendor (optional)
                  <select name="vendor">
                    <option value="">No vendor</option>
                    {vendors.filter(eligible).map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} / {v.category}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Expense type
                <select
                  value={meal ? "meal_bill" : "standard"}
                  onChange={(e) => setMeal(e.target.value === "meal_bill")}
                >
                  <option value="standard">Standard expense</option>
                  <option value="meal_bill">Confirmed meal bill</option>
                </select>
              </label>
              {meal ? (
                <p className="muted">
                  This bill replaces the selected ceremony's meal estimate.
                </p>
              ) : (
                <label>
                  Category
                  <input
                    required
                    name="category"
                    list="categories"
                    maxLength={50}
                    placeholder="e.g. Venue"
                  />
                  <datalist id="categories">
                    {[
                      "Venue",
                      "Decor",
                      "Photography",
                      "Catering",
                      "Music",
                      "Clothing",
                      "Travel",
                      "Other",
                    ].map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </label>
              )}
              <label>
                Ceremony
                <select key={String(meal)} required={meal} name="event">
                  <option value="">
                    {meal ? "Select a ceremony" : "Whole wedding"}
                  </option>
                  {events.map((e) => (
                    <option
                      disabled={meal && covered(e.id)}
                      key={e.id}
                      value={e.id}
                    >
                      {e.name}
                      {meal && covered(e.id) ? " (already billed)" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <Amount label="Agreed amount" />
              <label>
                Expense date
                <input
                  name="date"
                  required
                  type="date"
                  min="2000-01-01"
                  max="2100-12-31"
                  defaultValue={new Date().toLocaleDateString("sv-SE", ist)}
                />
              </label>
            </>
          ) : (
            <Amount label="Wedding budget" zero value={editor.budget} />
          )}
          <button className="primary submit" disabled={busy}>
            {editor === "expense" ? "Save expense" : "Save budget"}
          </button>
        </form>
      </section>
    );
  return (
    <div className="finances">
      <section className="card">
        <div className="cap">
          <h3>Wedding budget</h3>
          <button className="link" onClick={() => setEditor({ budget })}>
            Edit budget
          </button>
        </div>
        <div className="costGrid">
          {[
            ["Budget", budget],
            ["Committed", booked],
            ["Paid", d.paid_paise],
            ["Still due", d.balance_paise],
            ["Projected", forecast],
          ].map(([label, n]) => (
            <div key={label}>
              <span className="muted">{label}</span>
              <strong>{money(Number(n))}</strong>
            </div>
          ))}
        </div>
        {budget > 0 && (
          <div className="barMeter">
            <i
              style={{
                width: Math.min(100, (forecast / budget) * 100) + "%",
                background: forecast > budget ? "#b75130" : undefined,
              }}
            />
          </div>
        )}
        <Difference label="After bookings" budget={budget} cost={booked} />
        <Difference
          label="Including meal estimates"
          budget={budget}
          cost={forecast}
        />
      </section>
      {message && (
        <p className="costMessage" role="status">
          {message}
        </p>
      )}
      <section className="card">
        <div className="cap">
          <h3>Expenses</h3>
          <button
            className="primary small"
            onClick={() => setEditor("expense")}
          >
            <Icon name="plus" />
            Add expense
          </button>
        </div>
        <div className="costFilter">
          <select
            aria-label="Filter expenses"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="">All expenses</option>
            {events.map((e) => (
              <option value={e.id} key={e.id}>
                {e.name}
              </option>
            ))}
          </select>
          <button
            className="link"
            aria-pressed={unpaid}
            onClick={() => setUnpaid(!unpaid)}
          >
            {unpaid ? "Show all balances" : "Outstanding only"}
          </button>
        </div>
        {(filter || unpaid) && (
          <div className="line">
            <span>Filtered commitments</span>
            <b>{money(visible.reduce((n, b) => n + b.amount_paise, 0))}</b>
          </div>
        )}
        {!visible.length && (
          <p className="empty">
            {bills.length
              ? "No matching expenses."
              : "Add an agreed cost, then record deposits and payments."}
          </p>
        )}
        {visible.map((b) => (
          <Expense
            key={b.id}
            vendors={vendors}
            bill={b}
            event={events.find((e) => e.id === b.event)?.name}
            busy={busy}
            save={save}
            notify={setMessage}
          />
        ))}
      </section>
      <section className="card">
        <h3>Meal estimates</h3>
        <p className="muted">
          Confirmed guests &times; rate per guest. Estimates affect the forecast
          only.
        </p>
        {events.map((e) => {
          const rate = rates[e.id] ?? 0;
          const count = e.confirmed ?? 0;
          return (
            <details key={e.id} className="costItem">
              <summary>
                {e.name} &middot;{" "}
                {covered(e.id) ? "Meal bill booked" : money(rate * count)}
              </summary>
              {covered(e.id) ? (
                <p>Included in committed costs.</p>
              ) : (
                <form
                  key={rate}
                  onSubmit={async (ev) => {
                    ev.preventDefault();
                    const value = amount(new FormData(ev.currentTarget));
                    if (
                      await save(
                        "events/" + e.id + "/meal-rate",
                        { rate_paise: value, expected_paise: rate },
                        "PATCH",
                      )
                    )
                      setMessage("Meal estimate updated.");
                  }}
                >
                  <p>
                    {count} confirmed &times; {money(rate)}
                  </p>
                  <Amount label="Rate per guest" value={rate} zero />
                  <button disabled={busy} className="link">
                    Save rate
                  </button>
                </form>
              )}
            </details>
          );
        })}
      </section>
    </div>
  );
}
const eligible = (v: Vendor) =>
  v.status === "booked" || v.status === "completed";
export function Expense({
  vendors,
  bill: b,
  event,
  save,
  busy,
  notify,
}: {
  vendors?: Vendor[];
  bill: Bill;
  event?: string;
  save: Props["save"];
  busy: boolean;
  notify: (s: string) => void;
}) {
  const remaining = b.amount_paise - paid(b);
  const retry = useRef<{
    amount_paise: number;
    payment_id: string;
    version: number;
  } | null>(null);
  const [error, setError] = useState("");
  return (
    <details className="costItem">
      <summary>
        <strong>{b.name}</strong> &middot; {money(b.amount_paise)}
        <span className="workMeta">
          {vendors?.find((v) => v.id === b.vendor)?.name} {b.category} /{" "}
          {event || (b.event ? "Inactive ceremony" : "Whole wedding")} /{" "}
          {date(b.expense_date)}
        </span>
        <span className="workMeta">
          {money(paid(b))} paid &middot;{" "}
          {remaining ? money(remaining) + " due" : "Paid in full"}
        </span>
      </summary>
      {vendors && (b.vendor || vendors.some(eligible)) && (
        <form
          key={b.vendor ?? "empty"}
          onSubmit={async (e) => {
            e.preventDefault();
            const vendor = new FormData(e.currentTarget).get("vendor") || null;
            if (vendor === b.vendor) return;
            if (
              b.payments.length &&
              !confirm(
                "Change the vendor for this expense and its entire payment history?",
              )
            )
              return;
            if (
              await save(
                "expenses/" + b.id + "/vendor",
                { vendor, version: b.version },
                "PATCH",
              )
            )
              notify("Vendor updated.");
          }}
        >
          <label>
            Linked vendor
            <select name="vendor" defaultValue={b.vendor ?? ""}>
              <option value="">No vendor</option>
              {vendors
                .filter((v) => eligible(v) || v.id === b.vendor)
                .map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} / {v.category}
                  </option>
                ))}
            </select>
          </label>
          <button className="link" disabled={busy}>
            Update vendor
          </button>
        </form>
      )}
      {b.payments.length > 0 && (
        <>
          <b>Payment history</b>
          {b.payments.map((p) => (
            <div className="line" key={p.payment_id}>
              <span>
                {new Date(p.paid_at).toLocaleString("en-IN", {
                  ...ist,
                  dateStyle: "medium",
                  timeStyle: "short",
                })}{" "}
                IST
              </span>
              <b>{money(p.amount_paise)}</b>
            </div>
          ))}
        </>
      )}
      {remaining > 0 &&
        (b.payments.length >= 20 ? (
          <p>
            20 payments recorded. This expense has reached the payment limit.
          </p>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const n = amount(new FormData(form));
              if (!n || n > remaining) {
                setError(
                  "Enter a payment above zero and no more than " +
                    money(remaining) +
                    ".",
                );
                return;
              }
              if (!retry.current || retry.current.amount_paise !== n)
                retry.current = {
                  payment_id: crypto.randomUUID(),
                  amount_paise: n,
                  version: b.version,
                };
              setError("");
              notify("");
              if (await save("expenses/" + b.id + "/payments", retry.current)) {
                retry.current = null;
                form.reset();
                notify("Payment recorded for " + b.name + ".");
              } else
                setError(
                  "Payment not confirmed. Review the balance and history before retrying.",
                );
            }}
          >
            <Amount label="Payment amount" />
            <small className="muted">
              Record a payment already made to the vendor.
            </small>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button className="primary small" disabled={busy}>
              Record payment
            </button>
          </form>
        ))}
      {!b.payments.length && (
        <button
          className="link danger"
          disabled={busy}
          onClick={async () => {
            if (
              confirm("Void " + b.name + " and remove it from your totals?") &&
              (await save("expenses/" + b.id + "/void", { version: b.version }))
            )
              notify("Expense voided.");
          }}
        >
          Void expense
        </button>
      )}
    </details>
  );
}
