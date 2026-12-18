import { beforeEach, describe, expect, it } from "vitest";
import { addDocument, chunkText, retrieveOrRefuse, searchKb } from "@/lib/server/kb";
import { resetStore, store } from "@/lib/server/store";

beforeEach(() => resetStore());

describe("knowledge base", () => {
  it("chunks with overlap and handles empty text", () => {
    expect(chunkText("")).toEqual([]);
    expect(chunkText("word ".repeat(400)).length).toBeGreaterThan(1);
  });
  it("BM25 ranks the relevant document first, owner-isolated", () => {
    addDocument("u1", "Passkeys", "Passkeys use WebAuthn and are bound to one domain.");
    addDocument("u1", "Cooking", "Boil pasta in salted water for ten minutes.");
    addDocument("u2", "Passkeys", "Passkeys WebAuthn domain binding secret.");
    const hits = searchKb("u1", "WebAuthn passkeys domain");
    expect(hits[0]?.chunk.title).toBe("Passkeys");
    expect(hits.every((h) => h.chunk.ownerId === "u1")).toBe(true);
  });
  it("filter-before-rank: tags narrow the pool before scoring", () => {
    addDocument("u1", "A", "governance policy model allowlist", ["policy"]);
    addDocument("u1", "B", "governance policy model allowlist", ["other"]);
    const hits = searchKb("u1", "governance policy", { tags: ["policy"] });
    expect(hits.map((h) => h.chunk.title)).toEqual(["A"]);
  });
  it("below-threshold retrieval refuses and logs the miss", () => {
    addDocument("u1", "Guide", "BM25 search over documents.");
    const result = retrieveOrRefuse("u1", "quantum chromodynamics lattice gauge");
    expect("refusal" in result).toBe(true);
    expect(store.thresholdMisses.length).toBe(1);
    expect(store.audit.some((a) => a.action === "kb.threshold_refusal")).toBe(true);
  });
});
