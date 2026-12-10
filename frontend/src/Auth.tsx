import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { api, message, type Session } from "./api";
import { useSession } from "./session";
import { Alert } from "./ui";
export function Auth({ register = false }: { register?: boolean }) {
  const { session, setSession } = useSession(),
    navigate = useNavigate();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  if (session) return <Navigate to="/events" replace />;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(e.currentTarget);
    try {
      const result = await api<Session>(
        "/auth/" + (register ? "register" : "login"),
        { method: "POST", body: JSON.stringify(Object.fromEntries(form)) },
      );
      setSession(result);
      navigate("/events", { replace: true });
    } catch (error) {
      setError(message(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-layout">
      <section className="auth-story">
        <Link className="brand" to="/login">
          <span className="brand-symbol">g.</span> gather
        </Link>
        <div>
          <p className="eyebrow">LESS SCROLLING. MORE LIVING.</p>
          <h1>
            Good things
            <br />
            happen
            <br />
            <em>in person.</em>
          </h1>
          <p>
            Your next favourite memory is out there.
            <br />
            Find it. Book it. Be there.
          </p>
        </div>
        <span className="story-bottom">
          LIVE MUSIC · BIG IDEAS · UNFORGETTABLE NIGHTS
        </span>
      </section>
      <section className="auth-form">
        <div className="auth-inner">
          <p className="eyebrow">YOUR NEXT EXPERIENCE STARTS HERE</p>
          <h2>{register ? "Join the good times." : "Welcome back."}</h2>
          <p className="muted">
            {register
              ? "A little detail. A world of possibilities."
              : "Log in to find something worth stepping out for."}
          </p>
          <form onSubmit={submit}>
            {register && (
              <label>
                Your name
                <input
                  name="name"
                  autoComplete="name"
                  required
                  maxLength={100}
                  placeholder="Ada Lovelace"
                />
              </label>
            )}
            <label>
              Email address
              <input
                name="email"
                type="email"
                autoComplete="email"
                required
                placeholder="you@example.com"
              />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                required
                minLength={register ? 8 : 1}
                maxLength={72}
                autoComplete={register ? "new-password" : "current-password"}
                placeholder={
                  register ? "At least 8 characters" : "Your password"
                }
              />
            </label>
            {error && <Alert>{error}</Alert>}
            <button className="button primary wide" disabled={busy}>
              {busy
                ? "Please wait…"
                : register
                  ? "Create account →"
                  : "Let’s go →"}
            </button>
          </form>
          <p className="auth-switch">
            {register ? "Already part of the crowd?" : "New around here?"}{" "}
            <Link to={register ? "/login" : "/register"}>
              {register ? "Log in" : "Create an account"}
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
