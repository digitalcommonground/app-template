"use client";
import { startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  async function post(path: string, body: unknown) {
    const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error ?? "Request failed");
    return data;
  }
  async function submit(mode: "login" | "register") {
    setError("");
    try {
      await post(`/api/auth/${mode}`, { email, password });
      router.push("/"); router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Failed"); }
  }
  async function passkeyLogin() {
    setError("");
    try {
      const { options, challengeId } = await post("/api/auth/passkey/login/options", {});
      const response = await startAuthentication({ optionsJSON: options });
      await post("/api/auth/passkey/login/verify", { challengeId, response });
      router.push("/"); router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Passkey sign-in failed"); }
  }
  async function passkeyRegister() {
    setError(""); setNote("");
    try {
      const { options, challengeId } = await post("/api/auth/passkey/register/options", {});
      const response = await startRegistration({ optionsJSON: options });
      await post("/api/auth/passkey/register/verify", { challengeId, response });
      setNote("Passkey added. You can now sign in with it.");
    } catch (e) { setError(e instanceof Error ? e.message : "Passkey registration failed (sign in first)"); }
  }

  return (
    <section className="card">
      <h1>Sign in</h1>
      <p>Passkey if you have one; email and password always work as fallback.
      The first account created becomes admin.</p>
      <label htmlFor="email">Email</label>
      <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <label htmlFor="password">Password (10+ characters)</label>
      <input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      <div className="row">
        <button type="button" onClick={() => submit("login")}>Sign in</button>
        <button type="button" onClick={() => submit("register")}>Create account</button>
      </div>
      <div className="row">
        <button type="button" onClick={passkeyLogin}>Sign in with passkey</button>
        <button type="button" onClick={passkeyRegister}>Add a passkey (signed-in)</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {note && <p aria-live="polite">{note}</p>}
    </section>
  );
}
