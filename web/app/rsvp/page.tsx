"use client";
import { useEffect, useState } from "react";
import { api, Brand } from "../shared";
import { Reply, type Family } from "../reply";
type Invitation = Family & { couple: string };
export default function InvitationPage() {
  const [family, setFamily] = useState<Invitation>();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  useEffect(() => {
    let active = true;
    const token = location.hash.slice(1);
    if (!token) {
      setError("Open the personal link from your hosts.");
      return;
    }
    api<Invitation>("guest/invitation", undefined, "GET", token)
      .then((f) => {
        if (active) setFamily(f);
      })
      .catch((e) => setError(e.message));
    const reset = () => location.reload();
    window.addEventListener("hashchange", reset);
    return () => {
      active = false;
      window.removeEventListener("hashchange", reset);
    };
  }, []);
  return (
    <main className="setup">
      <header className="loginBar">
        <Brand />
      </header>
      <section className="card ceremonyForm invitePage">
        {error ? (
          <p role="alert">{error}</p>
        ) : !family ? (
          <p role="status">Opening your invitation?</p>
        ) : (
          <>
            <h1>{family.couple}</h1>
            <p>Dear {family.name}, please reply for each celebration.</p>
            {!family.replies.length && (
              <p>No active invitations. Please contact your hosts.</p>
            )}
            {family.replies.map((row) => (
              <div key={row.event}>
                <Reply
                  row={row}
                  key={row.version}
                  family={family}
                  submit={async (body) => {
                    setSaved("");
                    const token = location.hash.slice(1);
                    await api(
                      "guest/attendance/" + row.event,
                      body,
                      "PUT",
                      token,
                    );
                    const updated = await api<Invitation>(
                      "guest/invitation",
                      undefined,
                      "GET",
                      token,
                    );
                    setFamily(updated);
                    setSaved(row.event);
                    return true;
                  }}
                />
                {saved === row.event && (
                  <p role="status">Reply saved for {row.name}.</p>
                )}
              </div>
            ))}
          </>
        )}
      </section>
    </main>
  );
}
