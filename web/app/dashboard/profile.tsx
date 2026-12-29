"use client";
import { useRef, useState } from "react";
import { api, Icon } from "../shared";

type Info = { email: string; name: string };
export default function Profile() {
  const dialog = useRef<HTMLDialogElement>(null);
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
  function open() {
    setInfo(undefined);
    dialog.current?.showModal();
    run(async () => setInfo(await api<Info>("me")));
  }
  return (
    <>
      <button className="back" onClick={open}>
        <Icon name="user" />
        My profile
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="profile-title"
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="dialogHead">
          <h2 id="profile-title">My profile</h2>
          <button
            aria-label="Close profile"
            className="dismiss"
            onClick={() => dialog.current?.close()}
          >
            <Icon name="x" />
          </button>
        </div>
        {info && (
          <>
            <p>{info.email}</p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const name = new FormData(e.currentTarget).get("name");
                run(async () => {
                  await api("me", { name }, "PATCH");
                  dialog.current?.close();
                });
              }}
            >
              <label>
                Display name
                <input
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
            <div>
              <button
                className="link danger"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await api("auth/logout-all", {});
                    location.replace("/login");
                  })
                }
              >
                Sign out everywhere
              </button>
            </div>
          </>
        )}
        {busy && <p role="status">Please wait…</p>}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </dialog>
    </>
  );
}
