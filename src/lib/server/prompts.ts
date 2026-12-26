import { newId } from "./crypto";
import { HttpError } from "./http";
import { store, type PromptPreset } from "./store";

export const BUILTIN_PROMPTS: PromptPreset[] = [
  { id: "builtin:helpful", ownerId: "system", name: "Helpful assistant", body: "You are a helpful assistant. Answer from the retrieved sources when provided, cite them as [source-id], and say so when sources don't cover the question.", createdAt: 0, updatedAt: 0 },
  { id: "builtin:concise", ownerId: "system", name: "Concise", body: "Answer briefly and directly. Cite retrieved sources as [source-id].", createdAt: 0, updatedAt: 0 },
];

export function listPrompts(ownerId: string): PromptPreset[] {
  return [...BUILTIN_PROMPTS, ...[...store.prompts.values()].filter((p) => p.ownerId === ownerId)];
}
export function getPrompt(ownerId: string, id: string): PromptPreset {
  const p = listPrompts(ownerId).find((x) => x.id === id);
  if (!p) throw new HttpError(404, "Prompt not found", "not_found");
  return p;
}
export function createPrompt(ownerId: string, name: string, body: string): PromptPreset {
  if (typeof name !== "string" || typeof body !== "string" || !name.trim() || !body.trim()) throw new HttpError(400, "Name and body are required", "bad_input");
  const p = { id: newId("prm_"), ownerId, name: name.trim(), body, createdAt: Date.now(), updatedAt: Date.now() };
  store.prompts.set(p.id, p);
  return p;
}
export function updatePrompt(ownerId: string, id: string, patch: { name?: string; body?: string }): PromptPreset {
  const p = store.prompts.get(id);
  if (!p || p.ownerId !== ownerId) throw new HttpError(404, "Prompt not found", "not_found");
  // Same rules as createPrompt: an edit cannot blank the name or body.
  if (patch.name !== undefined && (typeof patch.name !== "string" || !patch.name.trim()))
    throw new HttpError(400, "Name cannot be empty", "bad_input");
  if (patch.body !== undefined && (typeof patch.body !== "string" || !patch.body.trim()))
    throw new HttpError(400, "Body cannot be empty", "bad_input");
  if (patch.name !== undefined) p.name = patch.name.trim();
  if (patch.body !== undefined) p.body = patch.body;
  p.updatedAt = Date.now();
  return p;
}
export function deletePrompt(ownerId: string, id: string): void {
  const p = store.prompts.get(id);
  if (!p || p.ownerId !== ownerId) throw new HttpError(404, "Prompt not found", "not_found");
  store.prompts.delete(id);
}
