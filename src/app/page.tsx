"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

interface Model { id: string; name: string; source: string; badge: { label: string } }
interface ChatResult {
  answer: string; refused: boolean;
  badge: { label: string } | null;
  citations: { sourceId: string; title: string }[];
}

export default function Home() {
  const [user, setUser] = useState<{ email: string; role: string } | null>(null);
  const [models, setModels] = useState<Model[]>([]);
  const [modelsLoading, setModelsLoading] = useState(true);
  const [modelsError, setModelsError] = useState("");
  const [modelsReload, setModelsReload] = useState(0);
  const [source, setSource] = useState("");
  const [freeOnly, setFreeOnly] = useState(false);
  const [modelId, setModelId] = useState("mock/echo");
  const [message, setMessage] = useState("What does the knowledge base say? Search the document.");
  const [useKb, setUseKb] = useState(true);
  const [result, setResult] = useState<ChatResult | null>(null);
  const [error, setError] = useState("");
  const [docTitle, setDocTitle] = useState("");
  const [docText, setDocText] = useState("");

  useEffect(() => {
    fetch("/api/auth/me").then(async (r) => { if (r.ok) setUser((await r.json()).user); }).catch(() => {});
  }, []);
  // Models-hang lesson: bound the client wait too, and surface failure
  // as an error with Retry — never an endless empty picker.
  useEffect(() => {
    if (!user) return;
    const q = new URLSearchParams();
    if (source) q.set("source", source);
    if (freeOnly) q.set("freeOnly", "true");
    let cancelled = false;
    fetch(`/api/models?${q}`, { signal: AbortSignal.timeout(8_000) })
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error ?? `Model list failed (${r.status})`);
        if (!cancelled) { setModels(data.models ?? []); setModelsError(""); }
      })
      .catch((e) => { if (!cancelled) setModelsError(e instanceof Error ? e.message : "Model list failed"); })
      .finally(() => { if (!cancelled) setModelsLoading(false); });
    return () => { cancelled = true; };
  }, [user, source, freeOnly, modelsReload]);
  const retryModels = () => {
    setModelsLoading(true); setModelsError(""); setModelsReload((n) => n + 1);
  };

  async function ask(e: React.FormEvent) {
    e.preventDefault(); setError("");
    const r = await fetch("/api/chat", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ message, modelId, useKb, freeOnly }),
    });
    const data = await r.json();
    if (!r.ok) setError(data.error ?? "Request failed"); else setResult(data);
  }
  async function addDoc(e: React.FormEvent) {
    e.preventDefault(); setError("");
    const r = await fetch("/api/kb", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: docTitle, text: docText }),
    });
    if (!r.ok) setError((await r.json()).error ?? "Upload failed");
    else { setDocTitle(""); setDocText(""); }
  }

  if (!user) return (
    <section className="card">
      <h1>Governed AI, passkeys, knowledge base, agent MCP</h1>
      <p>A Digital Common Ground template app. Sign in to try the chat, model
      sources with free-only filtering, and the citable knowledge base.</p>
      <p><Link href="/login">Sign in or create the first (admin) account</Link></p>
    </section>
  );

  return (
    <>
      <h1>Ask</h1>
      <p>Signed in as {user.email} ({user.role}).{user.role === "admin" && <> <Link href="/admin">Admin area</Link></>}</p>
      <form className="card" onSubmit={ask}>
        <div className="row">
          <div>
            <label htmlFor="source">Model source</label>
            <select id="source" value={source} onChange={(e) => { setModelsLoading(true); setSource(e.target.value); }}>
              <option value="">All sources</option>
              {["mock", "docker-model-runner", "local", "openrouter", "openai", "anthropic"].map((s) =>
                <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="model">Model</label>
            <select id="model" value={modelId} disabled={modelsLoading || !!modelsError}
              onChange={(e) => setModelId(e.target.value)}>
              {modelsLoading && <option value={modelId}>Loading models…</option>}
              {models.map((m) => <option key={m.id} value={m.id}>{m.badge.label}</option>)}
            </select>
            {modelsError && (
              <p className="error" role="alert">
                Couldn&apos;t load models: {modelsError}{" "}
                <button type="button" onClick={retryModels}>Retry</button>
              </p>
            )}
          </div>
        </div>
        <label className="checkbox"><input type="checkbox" checked={freeOnly} onChange={(e) => { setModelsLoading(true); setFreeOnly(e.target.checked); }} /> Free only (unknown-priced models hidden)</label>
        <label className="checkbox"><input type="checkbox" checked={useKb} onChange={(e) => setUseKb(e.target.checked)} /> Ground answers in my knowledge base</label>
        <label htmlFor="message">Question</label>
        <textarea id="message" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} />
        <button type="submit">Ask</button>
        {error && <p className="error" role="alert">{error}</p>}
        {result && (
          <div aria-live="polite">
            <p>{result.answer}</p>
            {result.badge && <p><span className="badge">{result.badge.label}</span></p>}
            {result.citations.length > 0 && (
              <ul>{result.citations.map((c) => <li key={c.sourceId}>[{c.sourceId}] {c.title}</li>)}</ul>
            )}
          </div>
        )}
      </form>
      <form className="card" onSubmit={addDoc}>
        <h2>Add a knowledge-base document</h2>
        <label htmlFor="docTitle">Title</label>
        <input id="docTitle" value={docTitle} onChange={(e) => setDocTitle(e.target.value)} required />
        <label htmlFor="docText">Text</label>
        <textarea id="docText" rows={5} value={docText} onChange={(e) => setDocText(e.target.value)} required />
        <button type="submit">Add document</button>
      </form>
    </>
  );
}
