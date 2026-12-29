"use client";
import { useState, useRef, useEffect } from "react";
import { Brand, Icon, api } from "../shared";

type Flow = {
  nonce: string;
  client_id: string | null;
  development: boolean;
  email: boolean;
  mailbox: boolean;
};
type GIS = {
  initialize: (settings: object) => void;
  renderButton: (target: HTMLElement, options: object) => void;
};
declare global {
  interface Window {
    google?: { accounts: { id: GIS } };
  }
}

export default function Login() {
  const [email, setEmail] = useState(""),
    [challenge, setChallenge] = useState(""),
    [error, setError] = useState("");
  const [busy, setBusy] = useState(false),
    [flow, setFlow] = useState<Flow>(),
    [simulate, setSimulate] = useState(false);
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);
  const alert = useRef<HTMLDivElement>(null),
    google = useRef<HTMLDivElement>(null);
  function fail(err: unknown) {
    setError(err instanceof Error ? err.message : "Sign-in failed.");
    requestAnimationFrame(() => alert.current?.focus());
  }
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }
  function signIn(path: string, data: object) {
    run(async () => {
      await api("auth/" + path, data);
      location.replace("/dashboard");
    });
  }
  function start() {
    run(async () => {
      const r = await api<{ challenge: string }>("auth/email/start", { email });
      setChallenge(r.challenge);
      setWait(30);
    });
  }
  useEffect(() => {
    let active = true;
    api<Flow>("auth/google/start", {})
      .then((f) => {
        if (active) setFlow(f);
      })
      .catch(() => {
        if (active)
          setError(
            "Google sign-in is unavailable. Try email or reload the page.",
          );
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!flow?.client_id || challenge) return;
    function show() {
      const gis = window.google?.accounts.id;
      if (!gis || !google.current) return;
      gis.initialize({
        client_id: flow?.client_id,
        nonce: flow?.nonce,
        callback: ({ credential }: { credential: string }) =>
          signIn("google", { credential }),
      });
      gis.renderButton(google.current, {
        theme: "outline",
        size: "large",
        shape: "pill",
        text: "continue_with",
      });
    }
    if (window.google) {
      show();
      return;
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.onload = show;
    script.onerror = () => fail(new Error("Google is unavailable."));
    document.head.append(script);
    return () => script.remove();
  }, [flow, challenge]);
  return (
    <main className="login">
      <header className="loginBar">
        <Brand />
        <a className="back" href="/">
          <Icon name="left" />
          Back to home
        </a>
      </header>
      <section className="loginBox">
        {challenge ? (
          <div id="verify">
            <h1>
              Check your <em>email.</em>
            </h1>
            <p>
              Use the six-digit code for <b>{email}</b>.
            </p>
            <form
              key={challenge}
              onSubmit={(e) => {
                e.preventDefault();
                signIn("email/verify", {
                  challenge,
                  code: new FormData(e.currentTarget).get("code"),
                });
              }}
            >
              <label htmlFor="code">One-time code</label>
              <input
                name="code"
                id="code"
                required
                autoFocus
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
              />
              <button disabled={busy} className="primary loginBtn">
                Verify and continue <Icon name="right" />
              </button>
            </form>
            <div className="choices">
              <button
                className="link"
                onClick={() => {
                  setChallenge("");
                  setError("");
                }}
              >
                Change email
              </button>
              <button
                className="link"
                disabled={busy || wait > 0}
                onClick={start}
              >
                {wait > 0 ? "Resend in " + wait + "s" : "Get a new code"}
              </button>
            </div>
          </div>
        ) : simulate ? (
          <div id="googleDemo">
            <h1>
              Google <em>simulation.</em>
            </h1>
            <p>This browser will use a fictional local identity.</p>
            <button
              disabled={busy}
              className="primary loginBtn"
              onClick={() => signIn("google", { credential: "simulate" })}
            >
              Continue with test account
            </button>
            <button className="link" onClick={() => setSimulate(false)}>
              Cancel
            </button>
          </div>
        ) : (
          <div id="methods">
            <h1>
              Welcome<em>.</em>
            </h1>
            <p>Sign in or create an account to plan together.</p>
            {flow?.client_id ? (
              <div id="googleLogin" ref={google} />
            ) : (
              <button
                disabled={!flow?.development || busy}
                className="google"
                onClick={() => setSimulate(true)}
              >
                Continue with Google
              </button>
            )}
            {flow?.email !== false && (
              <>
                <div className="divider">or</div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    start();
                  }}
                >
                  <label htmlFor="email">Email address</label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  <button className="primary loginBtn" disabled={busy}>
                    Continue with email <Icon name="right" />
                  </button>
                </form>
              </>
            )}
          </div>
        )}
        <div id="loginError" ref={alert} tabIndex={-1} role="alert">
          {error}
        </div>
        {flow?.mailbox && (
          <small className="smallNote">
            <Icon name="lock" />
            Local testing · Find codes in .local/mail/
          </small>
        )}
      </section>
    </main>
  );
}
