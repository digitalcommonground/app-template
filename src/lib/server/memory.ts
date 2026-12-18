/**
 * Context engineering seams (docs/AGENTIC-AI.md §5). Memory types stay
 * distinct; never dump all memory into context — retrieve the slice.
 * Canonical example: ordering groceries.
 *   episodic   = "ordered gummies last Tuesday"   (specific past event)
 *   semantic   = "likes lime"                     (learned preference)
 *   procedural = the ordering steps/workflow      (how to do it)
 *   short-term = the current cart conversation    (context window)
 */
export interface MemorySlice {
  shortTerm: string[];   // current conversation turns, trimmed
  episodic: string[];    // retrieved past events relevant to this task
  semantic: string[];    // retrieved facts/preferences relevant here
  procedural: string[];  // workflow steps for this task
}

/** Minimal context: trim history, cap each slice, stable prefix first. */
export function buildContext(
  systemPrefix: string,
  memory: Partial<MemorySlice>,
  userMessage: string,
  caps = { shortTerm: 10, episodic: 3, semantic: 3, procedural: 5 },
): { system: string; user: string } {
  const sections: string[] = [];
  const add = (label: string, items: string[] | undefined, cap: number) => {
    const slice = (items ?? []).slice(-cap);
    if (slice.length) sections.push(`## ${label}\n${slice.map((s) => `- ${s}`).join("\n")}`);
  };
  // Variable content goes after the stable (cacheable) system prefix.
  add("Relevant past events", memory.episodic, caps.episodic);
  add("Known preferences", memory.semantic, caps.semantic);
  add("Workflow", memory.procedural, caps.procedural);
  add("Conversation so far", memory.shortTerm, caps.shortTerm);
  return {
    system: systemPrefix,
    user: [...sections, `## Request\n${userMessage}`].join("\n\n"),
  };
}
