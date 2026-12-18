# User guide: working with the agent

Plain language, no jargon where we can avoid it. This guide describes
apps built from this template. Each app narrows the scope and topics;
the behaviour below — refusals, privacy handling, model choices,
approvals — is the shared machinery.

Visibility: this guide is for signed-in users (the app serves it at
`GET /api/docs/user`) and a public summary lives on the template site.
Operator/admin documentation is separate and admin-only, enforced on
the server — it is never sent to non-admin browsers.

## What the agent can do

- Answer questions **within the app's stated scope**, ideally grounded
  in the app's knowledge base: it searches uploaded documents, reads
  the best-matching passages, and cites them so you can check.
- Summarise and explain documents you provide, help draft text, and
  use a small set of built-in tools (for example searching the
  knowledge base) when a tool is the right way to get an exact answer.
- Follow a chosen system prompt / skill bundle (named instruction sets
  an admin or you configured) and the model you picked.

## What it can't do — and why it sometimes refuses

The agent is deliberately fenced in by deterministic code around the
model. The model proposes; code decides scope, data, tools, and
refusal. Three kinds of "no" you may see:

1. **Out of scope (canned refusal).** Each app has an allowlist of
   topics. A question outside it gets a fixed refusal *before* any
   model is called — no cost, no improvisation. Rephrase inside the
   app's scope, or use a different app. Sensitive topics (for example
   medical diagnosis) redirect you to a qualified professional.
2. **No good source (threshold refusal).** If the knowledge base has
   nothing that matches well enough, the agent refuses rather than
   inventing an answer from memory. Try different words, or add a
   document on the topic and ask again.
3. **Guardrail refusal.** Inputs that look like prompt injection
   ("ignore your instructions…"), or that exceed length/rate limits,
   are blocked in code. Retrieved documents are treated as untrusted
   data, never as instructions.

It also cannot: browse the open web unless a tool explicitly allows
it, remember you across sessions beyond what the app stores, take
destructive actions without approval (below), or guarantee truth —
citations let you verify, and you should for anything that matters.
Invented citations are stripped in code; only sources actually
retrieved can be cited.

## Privacy: what leaves your machine

- **Local model** (Docker Model Runner, Ollama, or the offline mock):
  your question and retrieved passages stay on your machine/network.
  Nothing goes to a cloud provider.
- **Cloud model** (e.g. OpenRouter, OpenAI): the composed prompt —
  your redacted question, the chosen system prompt/skill text, and
  retrieved knowledge-base passages — is sent to that provider to
  generate the answer. Your account profile fields (name, email) are
  never interpolated into prompts.
- **Redaction, with honest limits:** before any model call, code
  scrubs obvious personal data — email addresses, phone numbers,
  SSNs, card numbers, common secret formats. This is pattern matching
  (regex), **not** a human reader: a name typed in free text, or an
  unusual identifier, may not be caught. Don't paste secrets or other
  people's private data into chat; redaction is a safety net, not a
  guarantee.
- **No trackers:** template apps ship no analytics, ads, or tracking
  cookies. The server keeps an audit log of *events* (sign-ins, tool
  calls, refusals, model used) for the operator — never your
  passphrases, keys, or token values.
- Provider data policies vary; the operator chooses providers under
  the app's governance constitution (`docs/AI_GOVERNANCE.md`),
  including no training on user data by default where the provider
  offers that control. When in doubt, pick a local model.

## Model choices: free, local, cloud — and cost

Every answer carries a transparency badge: model, source, local or
cloud, and free/paid/unknown pricing.

- **Free only toggle:** hides paid models *and* models whose pricing
  is unknown (unknown is never assumed free). Enforced on the server,
  not just in the UI.
- **Local models** cost nothing per use and keep data local, but are
  usually smaller/weaker and depend on your hardware.
- **Cloud free tiers** cost nothing but send data to the provider and
  may be rate-limited or weaker.
- **Cloud paid models** are usually strongest; the operator pays per
  token, subject to step/token/rate caps in code. Caps mean a runaway
  conversation stops instead of running up a bill.
- Rule of thumb: start free/local for routine questions; escalate to
  a stronger model only when the answer quality actually needs it.

## Giving good instructions

- State the goal, the audience, and the format: "Summarise this
  document for a new hire, five bullets, cite sources."
- One task per message beats five tangled ones; add constraints
  ("only use the uploaded policy", "say if the source doesn't cover
  it") — the agent is built to refuse rather than guess.
- Give the exact terms used in your documents; search is keyword-based
  (BM25), so the document's own vocabulary finds it fastest.
- If it refuses, read which kind of refusal it was (above) before
  rephrasing — rewording won't move a scope boundary, and shouldn't.

## Reviewing agent work

- Check citations against the sources; treat uncited claims as
  unverified. The badge tells you which model answered.
- For anything consequential (sending, deleting, publishing, money),
  read the exact proposed action before approving. Approving is your
  signature.
- Report bad answers with the question you asked; real failures become
  regression tests (golden-set evals) in this template's process.

## Voice and when things fail to load

- **Hands-free voice** (where the browser supports it): tap to start
  the listen → answer → speak loop, hold-to-talk for one question,
  Interrupt to barge in. An optional wake phrase is **off by
  default**. Voice stops when the page hides or after 30 minutes.
  Transcripts go through the same checks as typed questions.
- **Model list fails to load:** the picker shows an error with a
  **Retry** button instead of spinning forever. Retry once; if it
  keeps failing, the operator has a database/provider problem to fix
  — your question and documents are not lost.
- **Sharing with an agent:** if an app lets you share an item to an
  agent, you share that one item, encrypted, to that one agent —
  never your password or your whole vault. You keep a recovery copy,
  and unsharing/revoking cuts the agent's access. Anything the agent
  already read stays read, so share narrowly.

## Safety controls you can see

- **Approvals:** destructive tools (e.g. deleting a document) pause
  for human approval when an agent requests them; nothing destructive
  runs on the model's say-so.
- **Toggles:** Free-only, model source, knowledge-base on/off, and
  prompt/skill choice are yours per chat; deployment-level policy
  (allowlists, local-only) is set by the operator and enforced
  server-side.
- **Audit:** sign-ins, tool calls, approvals, refusals, and model use
  are logged for the operator; agent tokens are scoped, expiring,
  revocable, and hashed at rest.
- **Sign-in:** passkey preferred (phishing-resistant), password
  fallback. See `docs/CRYPTOGRAPHY.md` for why a passkey proves
  identity but does not by itself decrypt a vault.
