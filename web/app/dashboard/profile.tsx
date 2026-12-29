"use client";
import { useEffect, useState } from "react";
import { api, Brand } from "../shared";

export function LoadingFields() {
  return (
    <div aria-hidden="true" className="loadingFields">
      <div className="placeholder" />
      <div className="placeholder" />
      <div className="placeholder" />
      <div className="placeholder" />
    </div>
  );
}
type Info = { email: string; name: string };
export default function Profile() {
  const [saved, setSaved] = useState(false);
  const [info, setInfo] = useState<Info>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    let version = 0;
    function refresh() {
      const current = ++version;
      api<Info>("me")
        .then((value) => {
          if (current === version) {
            setInfo(value);
            setError("");
          }
        })
        .catch((e) => {
          if (current === version) {
            setInfo(undefined);
            setError(e.message);
          }
        });
    }
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      version++;
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return (
    <main className="setup">
      <header className="loginBar">
        <Brand />
        <a className="back" href="#">
          Back to dashboard
        </a>
      </header>
      <section className="card profilePage">
        <h1>My profile</h1>
        {!info && !error && (
          <div role="status" aria-label="Loading profile">
            <LoadingFields />
          </div>
        )}
        {info && (
          <>
            <p>{info.email}</p>
            <form
              key={info.email}
              onSubmit={(e) => {
                e.preventDefault();
                const name = new FormData(e.currentTarget).get("name");
                run(async () => {
                  await api("me", { name }, "PATCH");
                  setSaved(true);
                });
              }}
            >
              <label>
                Display name
                <input
                  disabled={busy}
                  onChange={() => setSaved(false)}
                  required
                  maxLength={60}
                  name="name"
                  defaultValue={info.name}
                />
              </label>
              <button disabled={busy} className="primary submit">
                Save name
              </button>
            </form>
            {saved && <p role="status">Name saved</p>}
            <details>
              <summary>Manage sessions</summary>
              <p>
                Signing out everywhere ends your sessions on this device and all
                other devices.
              </p>
              <button
                className="link danger"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    if (
                      !window.confirm(
                        "Sign out on all devices, including this one?",
                      )
                    )
                      return;
                    await api("auth/logout-all", {});
                    location.replace("/login");
                  })
                }
              >
                Sign out everywhere
              </button>
            </details>
          </>
        )}
        {busy && <p role="status">Please wait…</p>}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </section>
    </main>
  );
}
