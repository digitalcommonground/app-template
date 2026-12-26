/**
 * Knowledge base: upload → chunk → BM25 search → cite.
 * BM25 (keyword ranking, not a model) is the default: exact terminology,
 * small/medium corpora, dependency-free and inspectable. Embeddings are
 * an optional seam behind searchKb(). Retrieval vs full-context stuffing:
 * stuff a tiny corpus with prompt caching; retrieve when the corpus is
 * large or recall risk is acceptable — document the choice per app
 * (docs/AGENTIC-AI.md). Filter before ranking (owner/tags), top-k only,
 * threshold refusal below the relevance cutoff.
 */
import { audit } from "./audit";
import { newId } from "./crypto";
import { policy } from "./governance";
import { HttpError } from "./http";
import { store, type KbChunk, type KbDocument } from "./store";

export function chunkText(text: string, size = 800, overlap = 100): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const chunks: string[] = [];
  for (let i = 0; i < clean.length; i += size - overlap) {
    chunks.push(clean.slice(i, i + size));
    if (i + size >= clean.length) break;
  }
  return chunks;
}

export function addDocument(ownerId: string, title: string, text: string, tags: string[] = []): KbDocument {
  if (typeof title !== "string" || typeof text !== "string" || !title.trim() || !text.trim()) throw new HttpError(400, "Title and text are required", "bad_input");
  if (text.length > 200_000) throw new HttpError(413, "Document too large (200k chars max)", "too_large");
  if (!Array.isArray(tags) || !tags.every((t) => typeof t === "string"))
    throw new HttpError(400, "Tags must be a list of strings", "bad_input");
  const doc: KbDocument = { id: newId("doc_"), ownerId, title: title.trim(), tags, createdAt: Date.now() };
  store.kbDocuments.set(doc.id, doc);
  chunkText(text).forEach((chunk, i) => {
    store.kbChunks.push({
      id: `${doc.id}:${i}`, documentId: doc.id, ownerId,
      title: doc.title, text: chunk, tags,
    });
  });
  audit(ownerId, "kb.document_added", doc.id);
  return doc;
}
export function listDocuments(ownerId: string): KbDocument[] {
  return [...store.kbDocuments.values()].filter((d) => d.ownerId === ownerId);
}

const tokenize = (s: string): string[] =>
  s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2);

export interface KbHit { chunk: KbChunk; score: number }
/** BM25 over the owner's chunks, filtered by tags before ranking. */
export function searchKb(ownerId: string, query: string, opts: { topK?: number; tags?: string[] } = {}): KbHit[] {
  const pool = store.kbChunks.filter((c) =>
    c.ownerId === ownerId && (!opts.tags?.length || opts.tags.every((t) => c.tags.includes(t))));
  const terms = [...new Set(tokenize(query))];
  if (!pool.length || !terms.length) return [];
  const docs = pool.map((c) => tokenize(`${c.title} ${c.text}`));
  const avgLen = docs.reduce((n, d) => n + d.length, 0) / docs.length;
  const df = new Map(terms.map((t) => [t, docs.filter((d) => d.includes(t)).length]));
  const k1 = 1.5, b = 0.75;
  return pool
    .map((chunk, i) => {
      const doc = docs[i]!;
      let score = 0;
      for (const t of terms) {
        const tf = doc.filter((w) => w === t).length;
        if (!tf) continue;
        const idf = Math.log(1 + (pool.length - df.get(t)! + 0.5) / (df.get(t)! + 0.5));
        score += idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * doc.length) / avgLen)));
      }
      return { chunk, score };
    })
    .filter((h) => h.score > 0)
    .sort((a, b2) => b2.score - a.score)
    .slice(0, opts.topK ?? policy.retrieval.topK);
}

/**
 * Threshold gate: below the relevance cutoff, refuse with the canned
 * refusal and log the miss for eval review — never improvise.
 */
export function retrieveOrRefuse(ownerId: string, query: string, opts: { tags?: string[] } = {}):
  { hits: KbHit[] } | { refusal: string; topScore: number } {
  const hits = searchKb(ownerId, query, opts);
  const topScore = hits[0]?.score ?? 0;
  if (topScore < policy.retrieval.minScore) {
    store.thresholdMisses.push({ query, topScore, at: Date.now() });
    audit(ownerId, "kb.threshold_refusal", `score=${topScore.toFixed(3)}`);
    return { refusal: policy.scope.thresholdRefusal, topScore };
  }
  return { hits };
}
