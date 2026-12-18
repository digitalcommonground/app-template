/**
 * User documentation served to signed-in users (GET /api/docs/user).
 * Structured summary of docs/USER-GUIDE.md — keep the two in agreement.
 * Unlike adminDocs.ts this is not sensitive, but it is still served
 * only after sign-in so each app controls its audience; the static
 * site carries the public summary. No secrets or operator detail here.
 */
export const USER_DOCS = [
  {
    slug: "can-and-cant",
    title: "What the agent can and can't do",
    body: "It answers within this app's stated scope, grounded in the knowledge base with citations you can check, and uses a small set of gated tools. Out-of-scope questions get a fixed refusal before any model is called; questions with no good source get a threshold refusal instead of an invented answer; injection attempts and over-limit inputs are blocked in code. Invented citations are stripped — only retrieved sources can be cited.",
  },
  {
    slug: "privacy",
    title: "Privacy: what leaves your machine",
    body: "Local models keep your question and retrieved passages on your machine. Cloud models receive the composed prompt (redacted question, chosen prompt/skill text, retrieved passages); your name/email are never interpolated into prompts. Redaction scrubs obvious emails, phone numbers, SSNs, card numbers, and secret formats before any model call — pattern matching, not a human reader, so free-text names may not be caught. Do not paste secrets. No analytics, ads, or tracking cookies; the audit log records events, never passphrases, keys, or token values.",
  },
  {
    slug: "models",
    title: "Model choices: free, local, cloud",
    body: "Every answer shows a badge: model, source, local or cloud, free/paid/unknown pricing. The Free-only toggle hides paid and unknown-priced models (unknown is never assumed free), enforced server-side. Local is free and private but usually weaker; cloud free tiers send data to the provider; cloud paid is usually strongest and capped by step/token/rate limits. Start free/local; escalate only when quality needs it.",
  },
  {
    slug: "instructions-and-review",
    title: "Giving instructions and reviewing work",
    body: "State goal, audience, and format; one task per message; use the exact terms from your documents (search is keyword-based). Check citations for anything that matters and note which model answered. Destructive tool actions pause for human approval — read the exact proposed action before approving; approving is your signature.",
  },
  {
    slug: "voice-and-loading",
    title: "Voice and when things fail to load",
    body: "Hands-free voice (where supported): tap for the listen-answer-speak loop, hold-to-talk for one question, Interrupt to barge in; the optional wake phrase is off by default, and voice stops when the page hides or after 30 minutes. If the model list fails to load, the picker shows an error with Retry instead of spinning forever. Sharing an item to an agent shares that one encrypted item to that one agent — never your password or whole vault — and you keep a recovery copy.",
  },
  {
    slug: "safety-controls",
    title: "Safety controls",
    body: "Approvals for destructive tools, Free-only/source/knowledge-base toggles per chat, deployment policy enforced server-side, scoped expiring revocable agent tokens hashed at rest, and an operator audit log. Passkey sign-in is preferred (phishing-resistant) with password fallback; see docs/CRYPTOGRAPHY.md in the repository for why a passkey proves identity but does not by itself decrypt a vault.",
  },
] as const;
