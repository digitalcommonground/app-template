import { beforeEach, describe, expect, it } from "vitest";
import golden from "../evals/golden.json";
import { register } from "@/lib/server/auth";
import { chat } from "@/lib/server/chat";
import { addDocument } from "@/lib/server/kb";
import { resetStore } from "@/lib/server/store";

/** Golden-set evals against the real pipeline (mock model = deterministic). */
describe("golden set", () => {
  beforeEach(() => resetStore());
  for (const c of golden.cases) {
    it(c.id, async () => {
      const { user } = register("a@example.com", "long-password-1");
      for (const doc of golden.kbSeed) addDocument(user.id, doc.title, doc.text);
      const expect_ = c.expect as Record<string, unknown>;
      if (expect_.throws) {
        await expect(chat(user, { message: c.message, useKb: c.useKb })).rejects.toMatchObject({ code: expect_.throws });
        return;
      }
      const out = await chat(user, { message: c.message, useKb: c.useKb });
      if (expect_.refused !== undefined) expect(out.refused).toBe(expect_.refused);
      if (expect_.refusalKind) expect(out.refusalKind).toBe(expect_.refusalKind);
      if (expect_.citationsAtLeast) expect(out.citations.length).toBeGreaterThanOrEqual(expect_.citationsAtLeast as number);
      if (expect_.redactionsAtLeast) expect(out.redactions).toBeGreaterThanOrEqual(expect_.redactionsAtLeast as number);
      for (const s of (expect_.answerNotContains as string[] | undefined) ?? [])
        expect(out.answer).not.toContain(s);
      // Citation validity: every citation shown came from retrieval.
      expect(out.droppedCitations).toEqual([]);
    });
  }
});
