/**
 * Hands-free voice pattern (llm-chat lesson): a pure state machine so
 * the loop is testable without a microphone. The UI layer only runs
 * the returned effects (recognition / speech synthesis / submit).
 *
 * Rules that matter:
 * - Tap toggles a hands-free loop: listen -> submit -> speak -> listen.
 * - Hold-to-talk is the one-shot alternative (press, speak, release).
 * - Interrupt (barge-in) cancels speech/thinking immediately.
 * - Optional wake phrase, OFF by default; when on, transcripts must
 *   start with it and the phrase is stripped before submit.
 * - Hiding the page or 30 minutes elapsed stops everything — a
 *   forgotten hands-free session must not keep the mic open.
 * - Recognition restarts are budgeted with backoff: at most
 *   MAX_RESTARTS consecutive restarts (ignored utterance / silence
 *   end) with doubling delay, then the loop stops instead of chiming
 *   forever. A successful submit resets the budget. Hold-to-talk
 *   never restarts — one press, one utterance.
 * Real-device mic behaviour still needs a manual test per app.
 */
export const MAX_HANDS_FREE_MS = 30 * 60 * 1000;
export const DEFAULT_WAKE_PHRASE = "hey assistant";
export const MAX_RESTARTS = 5;
export const RESTART_BASE_DELAY_MS = 250;
export const RESTART_MAX_DELAY_MS = 4_000;

export type VoiceMode = "off" | "handsFree" | "hold";
export type VoicePhase = "idle" | "listening" | "thinking" | "speaking";
export interface VoiceState {
  mode: VoiceMode; phase: VoicePhase;
  wakePhraseEnabled: boolean; wakePhrase: string;
  startedAt: number | null;
  /** Consecutive recognition restarts since last successful submit. */
  restartCount: number;
}
export type VoiceEffect =
  | { type: "startRecognition"; delayMs?: number }
  | { type: "stopRecognition" }
  | { type: "submit"; text: string }
  | { type: "speak"; text: string }
  | { type: "cancelSpeech" };

export type VoiceEvent =
  | { type: "tap"; now: number }
  | { type: "holdStart"; now: number }
  | { type: "holdEnd" }
  | { type: "transcript"; text: string }
  | { type: "answer"; text: string }
  | { type: "speechDone" }
  | { type: "recognitionEnded" }
  | { type: "interrupt" }
  | { type: "hide" }
  | { type: "timeout" }
  | { type: "error" }
  | { type: "setWakePhrase"; enabled: boolean; phrase?: string };

export const initialVoiceState = (): VoiceState => ({
  mode: "off", phase: "idle",
  wakePhraseEnabled: false, wakePhrase: DEFAULT_WAKE_PHRASE,
  startedAt: null, restartCount: 0,
});

const off = (s: VoiceState): VoiceState => ({ ...s, mode: "off", phase: "idle", startedAt: null, restartCount: 0 });
const stopEffects: VoiceEffect[] = [{ type: "stopRecognition" }, { type: "cancelSpeech" }];

/** Budgeted restart with exponential backoff; budget spent = stop. */
function restart(s: VoiceState): { state: VoiceState; effects: VoiceEffect[] } {
  if (s.restartCount >= MAX_RESTARTS) return { state: off(s), effects: stopEffects };
  const delayMs = Math.min(RESTART_MAX_DELAY_MS, RESTART_BASE_DELAY_MS * 2 ** s.restartCount);
  return {
    state: { ...s, restartCount: s.restartCount + 1 },
    effects: [{ type: "startRecognition", delayMs }],
  };
}

export function voiceTransition(
  s: VoiceState, e: VoiceEvent,
): { state: VoiceState; effects: VoiceEffect[] } {
  switch (e.type) {
    case "setWakePhrase":
      return { state: { ...s, wakePhraseEnabled: e.enabled, wakePhrase: e.phrase ?? s.wakePhrase }, effects: [] };
    case "tap":
      if (s.mode === "handsFree") return { state: off(s), effects: stopEffects };
      return {
        state: { ...s, mode: "handsFree", phase: "listening", startedAt: e.now, restartCount: 0 },
        effects: [{ type: "startRecognition" }],
      };
    case "holdStart":
      if (s.mode !== "off") return { state: s, effects: [] };
      return {
        state: { ...s, mode: "hold", phase: "listening", startedAt: e.now, restartCount: 0 },
        effects: [{ type: "startRecognition" }],
      };
    case "holdEnd":
      if (s.mode !== "hold" || s.phase !== "listening") return { state: s, effects: [] };
      return { state: off(s), effects: [{ type: "stopRecognition" }] };
    case "transcript": {
      if (s.phase !== "listening") return { state: s, effects: [] };
      let text = e.text.trim();
      if (s.wakePhraseEnabled) {
        const phrase = s.wakePhrase.trim().toLowerCase();
        // Ignored utterance: recognition already ended (one-shot), so
        // restart it — otherwise the UI says "Listening" with no mic.
        // Restarting on a final transcript is not a tight loop.
        if (!text.toLowerCase().startsWith(phrase)) {
          // Hold-to-talk never restarts: one press, one utterance.
          if (s.mode === "hold") return { state: off(s), effects: [{ type: "stopRecognition" }] };
          return restart(s);
        }
        text = text.slice(phrase.length).replace(/^[\s,.:;!?-]+/, "").trim();
      }
      if (!text) {
        if (s.mode === "hold") return { state: off(s), effects: [{ type: "stopRecognition" }] };
        return restart(s);
      }
      return {
        state: { ...s, phase: "thinking", restartCount: 0 },
        effects: [{ type: "stopRecognition" }, { type: "submit", text }],
      };
    }
    case "answer":
      if (s.phase !== "thinking") return { state: s, effects: [] };
      return { state: { ...s, phase: "speaking" }, effects: [{ type: "speak", text: e.text }] };
    case "speechDone":
      if (s.phase !== "speaking") return { state: s, effects: [] };
      if (s.mode === "handsFree")
        return { state: { ...s, phase: "listening" }, effects: [{ type: "startRecognition" }] };
      return { state: off(s), effects: [] };
    case "recognitionEnded":
      // Browser ended recognition (silence timeout). Hands-free keeps
      // listening; hold-to-talk ends. After an error the mode is
      // already off, so this is a no-op and cannot loop.
      if (s.phase !== "listening") return { state: s, effects: [] };
      if (s.mode === "handsFree") return restart(s);
      return { state: off(s), effects: [] };
    case "interrupt":
      if (s.phase !== "speaking" && s.phase !== "thinking") return { state: s, effects: [] };
      if (s.mode === "handsFree")
        return {
          state: { ...s, phase: "listening" },
          effects: [{ type: "cancelSpeech" }, { type: "startRecognition" }],
        };
      return { state: off(s), effects: stopEffects };
    case "hide":
    case "timeout":
    case "error":
      if (s.mode === "off") return { state: s, effects: [] };
      return { state: off(s), effects: stopEffects };
  }
}

/** True when a hands-free/hold session has hit the hard time cap. */
export function voiceTimedOut(s: VoiceState, now: number): boolean {
  return s.startedAt !== null && now - s.startedAt >= MAX_HANDS_FREE_MS;
}
