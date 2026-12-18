"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  initialVoiceState, voiceTimedOut, voiceTransition,
  type VoiceEffect, type VoiceEvent, type VoiceState,
} from "@/lib/voice";

interface Model { id: string; name: string; source: string; badge: { label: string } }
// Minimal Web Speech shapes (not in TS DOM lib everywhere).
interface RecognitionResultEvent { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }
interface Recognition {
  continuous: boolean; interimResults: boolean; lang: string;
  onresult: ((e: RecognitionResultEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void; stop: () => void;
}
type RecognitionCtor = new () => Recognition;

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
  const [voice, setVoice] = useState<VoiceState>(initialVoiceState);
  const [voiceError, setVoiceError] = useState("");
  const voiceRef = useRef(voice);
  const recognitionRef = useRef<Recognition | null>(null);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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

  async function askText(text: string) {
    setError("");
    try {
      const r = await fetch("/api/chat", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: text, modelId, useKb, freeOnly }),
        signal: AbortSignal.timeout(90_000),
      });
      const data = await r.json();
      if (!r.ok) { setError(data.error ?? "Request failed"); transitionVoice({ type: "error" }); }
      else { setResult(data); transitionVoice({ type: "answer", text: data.answer ?? "" }); }
    } catch {
      setError("Request failed or timed out"); transitionVoice({ type: "error" });
    }
  }
  async function ask(e: React.FormEvent) {
    e.preventDefault(); await askText(message);
  }

  // Hands-free voice (src/lib/voice.ts): UI runs the machine's effects.
  // Feature-detected — browsers without speech recognition keep text.
  function runVoiceEffects(effects: VoiceEffect[]) {
    for (const fx of effects) {
      if (fx.type === "startRecognition") {
        // Budgeted restart backoff from the state machine; a stop/hide
        // in the meantime cancels the pending restart (timer cleared
        // on stopRecognition, state re-checked when it fires).
        if (fx.delayMs) {
          if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
          restartTimerRef.current = setTimeout(() => {
            restartTimerRef.current = null;
            if (voiceRef.current.mode === "handsFree" && voiceRef.current.phase === "listening")
              runVoiceEffects([{ type: "startRecognition" }]);
          }, fx.delayMs);
          continue;
        }
        const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
        const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
        if (!Ctor) {
          setVoiceError("Voice input is not supported in this browser; typing still works.");
          transitionVoice({ type: "error" });
          continue;
        }
        const rec = new Ctor();
        rec.continuous = false; rec.interimResults = false;
        rec.lang = navigator.language || "en-US";
        rec.onresult = (ev) => {
          const last = ev.results[ev.results.length - 1];
          if (last?.isFinal) transitionVoice({ type: "transcript", text: last[0]?.transcript ?? "" });
        };
        rec.onerror = () => transitionVoice({ type: "error" });
        // Guard: a stale recognition ending must not restart a newer one.
        rec.onend = () => {
          if (recognitionRef.current === rec) transitionVoice({ type: "recognitionEnded" });
        };
        recognitionRef.current = rec;
        try { rec.start(); } catch { transitionVoice({ type: "error" }); }
      } else if (fx.type === "stopRecognition") {
        if (restartTimerRef.current) { clearTimeout(restartTimerRef.current); restartTimerRef.current = null; }
        try { recognitionRef.current?.stop(); } catch { /* already stopped */ }
        recognitionRef.current = null;
      } else if (fx.type === "submit") {
        setMessage(fx.text); void askText(fx.text);
      } else if (fx.type === "speak") {
        if ("speechSynthesis" in window) {
          const utterance = new SpeechSynthesisUtterance(fx.text);
          utterance.onend = () => transitionVoice({ type: "speechDone" });
          utterance.onerror = () => transitionVoice({ type: "speechDone" });
          window.speechSynthesis.speak(utterance);
        } else transitionVoice({ type: "speechDone" });
      } else if (fx.type === "cancelSpeech") {
        if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      }
    }
  }
  function transitionVoice(event: VoiceEvent) {
    const { state, effects } = voiceTransition(voiceRef.current, event);
    voiceRef.current = state; setVoice(state);
    runVoiceEffects(effects);
  }
  useEffect(() => {
    const onVisibility = () => { if (document.hidden) transitionVoice({ type: "hide" }); };
    const timer = setInterval(() => {
      if (voiceTimedOut(voiceRef.current, Date.now())) transitionVoice({ type: "timeout" });
    }, 30_000);
    document.addEventListener("visibilitychange", onVisibility);
    return () => { document.removeEventListener("visibilitychange", onVisibility); clearInterval(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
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
        <div className="row" aria-label="Voice controls">
          <button type="button" aria-pressed={voice.mode === "handsFree"}
            onClick={() => { setVoiceError(""); transitionVoice({ type: "tap", now: Date.now() }); }}>
            {voice.mode === "handsFree" ? "Stop hands-free voice" : "Start hands-free voice"}
          </button>
          <button type="button"
            onPointerDown={() => { setVoiceError(""); transitionVoice({ type: "holdStart", now: Date.now() }); }}
            onPointerUp={() => transitionVoice({ type: "holdEnd" })}
            onPointerLeave={() => transitionVoice({ type: "holdEnd" })}>
            Hold to talk
          </button>
          {(voice.phase === "speaking" || voice.phase === "thinking") && (
            <button type="button" onClick={() => transitionVoice({ type: "interrupt" })}>Interrupt</button>
          )}
        </div>
        <label className="checkbox">
          <input type="checkbox" checked={voice.wakePhraseEnabled}
            onChange={(e) => transitionVoice({ type: "setWakePhrase", enabled: e.target.checked })} />
          Require wake phrase (“{voice.wakePhrase}”) — off by default
        </label>
        <p aria-live="polite">
          {voice.mode === "off" ? "Voice off." :
            voice.phase === "listening" ? "Listening…" :
            voice.phase === "thinking" ? "Thinking…" :
            voice.phase === "speaking" ? "Speaking — Interrupt to barge in." : "Voice ready."}
          {" "}Hands-free stops when the page hides or after 30 minutes.
        </p>
        {voiceError && <p className="error" role="alert">{voiceError}</p>}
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
