import { describe, expect, it } from "vitest";
import {
  initialVoiceState, MAX_HANDS_FREE_MS, voiceTimedOut, voiceTransition, type VoiceState,
} from "@/lib/voice";

const run = (s: VoiceState, ...events: Parameters<typeof voiceTransition>[1][]) => {
  let state = s; const effects: string[] = [];
  for (const e of events) {
    const r = voiceTransition(state, e); state = r.state;
    effects.push(...r.effects.map((x) => x.type));
  }
  return { state, effects };
};

describe("hands-free voice state machine", () => {
  it("tap starts the loop; transcript submits; answer speaks; done listens again", () => {
    const { state, effects } = run(initialVoiceState(),
      { type: "tap", now: 0 },
      { type: "transcript", text: "what does the guide say?" },
      { type: "answer", text: "It says this." },
      { type: "speechDone" });
    expect(effects).toEqual(["startRecognition", "stopRecognition", "submit", "speak", "startRecognition"]);
    expect(state).toMatchObject({ mode: "handsFree", phase: "listening" });
  });

  it("tap again, hide, timeout, and error all stop mic + speech", () => {
    for (const end of [{ type: "tap", now: 1 }, { type: "hide" }, { type: "timeout" }, { type: "error" }] as const) {
      const { state, effects } = run(initialVoiceState(), { type: "tap", now: 0 }, end);
      expect(state.mode).toBe("off");
      expect(effects).toContain("stopRecognition");
      expect(effects).toContain("cancelSpeech");
    }
  });

  it("hold-to-talk is one-shot: release before transcript stops, no loop after speech", () => {
    const released = run(initialVoiceState(), { type: "holdStart", now: 0 }, { type: "holdEnd" });
    expect(released.state.mode).toBe("off");
    const spoken = run(initialVoiceState(),
      { type: "holdStart", now: 0 },
      { type: "transcript", text: "hello" },
      { type: "answer", text: "hi" },
      { type: "speechDone" });
    expect(spoken.state.mode).toBe("off");
    expect(spoken.effects.filter((e) => e === "startRecognition")).toHaveLength(1);
  });

  it("interrupt barges in: cancels speech and listens again (hands-free)", () => {
    const { state, effects } = run(initialVoiceState(),
      { type: "tap", now: 0 },
      { type: "transcript", text: "long answer please" },
      { type: "answer", text: "…" },
      { type: "interrupt" });
    expect(state).toMatchObject({ mode: "handsFree", phase: "listening" });
    expect(effects.slice(-2)).toEqual(["cancelSpeech", "startRecognition"]);
  });

  it("wake phrase is off by default; when on it gates and is stripped", () => {
    const plain = voiceTransition(
      { ...initialVoiceState(), mode: "handsFree", phase: "listening" },
      { type: "transcript", text: "just ask" });
    expect(plain.effects).toContainEqual({ type: "submit", text: "just ask" });

    const gated: VoiceState = {
      ...initialVoiceState(), mode: "handsFree", phase: "listening", wakePhraseEnabled: true,
    };
    expect(voiceTransition(gated, { type: "transcript", text: "just ask" }).effects)
      .toEqual([{ type: "startRecognition" }]); // ignored, but mic restarts
    expect(voiceTransition(gated, { type: "transcript", text: "Hey assistant, just ask" }).effects)
      .toContainEqual({ type: "submit", text: "just ask" });
    expect(voiceTransition(gated, { type: "transcript", text: "hey assistant" }).effects)
      .toEqual([{ type: "startRecognition" }]);
  });

  it("recognition ending restarts hands-free listening, ends hold, no-ops when off", () => {
    const hf = run(initialVoiceState(), { type: "tap", now: 0 }, { type: "recognitionEnded" });
    expect(hf.state).toMatchObject({ mode: "handsFree", phase: "listening" });
    expect(hf.effects).toEqual(["startRecognition", "startRecognition"]);
    const hold = run(initialVoiceState(), { type: "holdStart", now: 0 }, { type: "recognitionEnded" });
    expect(hold.state.mode).toBe("off");
    const offState = voiceTransition(initialVoiceState(), { type: "recognitionEnded" });
    expect(offState.effects).toEqual([]);
  });

  it("transcripts outside listening are ignored; 30-minute cap applies", () => {
    const idle = voiceTransition(initialVoiceState(), { type: "transcript", text: "hi" });
    expect(idle.effects).toEqual([]);
    const { state } = run(initialVoiceState(), { type: "tap", now: 1_000 });
    expect(voiceTimedOut(state, 1_000 + MAX_HANDS_FREE_MS - 1)).toBe(false);
    expect(voiceTimedOut(state, 1_000 + MAX_HANDS_FREE_MS)).toBe(true);
  });
});
