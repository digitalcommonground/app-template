/**
 * Skills: reusable, markdown-based instruction bundles attachable to a
 * chat. Versioned — every edit appends to history, never rewrites it.
 */
import { newId } from "./crypto";
import { HttpError } from "./http";
import { store, type Skill } from "./store";

export function listSkills(ownerId: string): Skill[] {
  return [...store.skills.values()].filter((s) => s.ownerId === ownerId);
}
export function createSkill(ownerId: string, name: string, markdown: string): Skill {
  if (typeof name !== "string" || typeof markdown !== "string" || !name.trim() || !markdown.trim()) throw new HttpError(400, "Name and markdown are required", "bad_input");
  const skill: Skill = {
    id: newId("skl_"), ownerId, name: name.trim(), markdown, version: 1,
    history: [{ version: 1, markdown, at: Date.now() }],
  };
  store.skills.set(skill.id, skill);
  return skill;
}
export function updateSkill(ownerId: string, id: string, markdown: string): Skill {
  const s = store.skills.get(id);
  if (!s || s.ownerId !== ownerId) throw new HttpError(404, "Skill not found", "not_found");
  if (typeof markdown !== "string" || !markdown.trim())
    throw new HttpError(400, "Markdown cannot be empty", "bad_input");
  s.version += 1;
  s.markdown = markdown;
  s.history.push({ version: s.version, markdown, at: Date.now() });
  return s;
}
export function deleteSkill(ownerId: string, id: string): void {
  const s = store.skills.get(id);
  if (!s || s.ownerId !== ownerId) throw new HttpError(404, "Skill not found", "not_found");
  store.skills.delete(id);
}
/** Compose the stable system prefix: prompt + attached skills. */
export function composeSystemPrompt(base: string, skills: Skill[]): string {
  if (!skills.length) return base;
  return [base, ...skills.map((s) => `\n## Skill: ${s.name} (v${s.version})\n${s.markdown}`)].join("\n");
}
export function skillsByIds(ownerId: string, ids: string[]): Skill[] {
  if (!Array.isArray(ids)) throw new HttpError(400, "skillIds must be a list", "bad_input");
  return ids.map((id) => {
    const s = store.skills.get(id);
    if (!s || s.ownerId !== ownerId) throw new HttpError(404, `Skill ${id} not found`, "not_found");
    return s;
  });
}
