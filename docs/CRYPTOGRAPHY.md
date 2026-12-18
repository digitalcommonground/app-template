# Cryptography for novices

Plain-language notes for people building on this template, especially
anyone adding a private vault (passwords, notes, files) to an app.
Analogies first, then the accurate version, then the honest limits.

**The one-sentence version:** a passkey proves *who you are*; a master
passphrase produces *the key that decrypts your data*. Those are
different jobs, and confusing them is the most common design mistake.

> Scope note: this template ships passkey login, password hashing,
> hashed session/agent tokens, and the per-agent encrypted-vault seam
> (§9: server stores opaque ciphertext + wrapped keys only). It does
> **not** ship a human vault UI, client-side AES-GCM encryption, or
> WebAuthn PRF unlock — those sections describe the pattern to follow
> when an app adds one, and say so explicitly. Never claim a
> protection the code does not have.

## 1. Passkey vs master passphrase: different jobs

**Passkey = proving identity (signing).** Think of a wax seal only you
can stamp. At registration your device creates a key pair: the private
key stays on your device/authenticator, the server stores only the
public key. At login the server sends a random one-time challenge;
your device signs it (after Face ID / fingerprint / PIN unlocks the
key locally); the server checks the signature against the stored
public key. The private key never leaves the device, the challenge is
single-use so a captured signature can't be replayed, and the
credential is bound to one domain, so a look-alike phishing site gets
nothing useful. In this repo: `src/lib/server/passkeys.ts` (single-use
challenges, host-derived RP ID, only the public key stored).

**Master passphrase = deriving an encryption key (decrypting).** Think
of a combination that *manufactures* the key to a safe, on the spot,
every time. The passphrase itself is never stored and never sent to
the server; it is run through a slow key-derivation function (§4) to
produce a key, and that key unwraps your vault key (§5). Whoever
knows the passphrase can decrypt — the server cannot tell whether it's
you or someone who guessed/stole it.

Why a passkey alone can't decrypt a vault: signing is not decrypting.
A normal WebAuthn signature gives the server proof, but gives your
browser no secret bytes to use as an encryption key — by design, the
private key never leaves the authenticator. (The PRF extension in §5
is the exception, with trade-offs.) So "log in with passkey, vault
opens" requires either a passphrase as well, or PRF, or the server
holding a key — and that last option is not zero-knowledge (§2).

Why a passphrase alone is weaker identity: it is a shared secret you
type. It can be phished (a fake page can collect it), guessed,
reused from a breached site, or keylogged, and the server can't
distinguish you from anyone else who knows it. A passkey can't be
phished that way and there's no secret to leak from the server's
database. Good vault design uses both: passkey to prove identity to
the server, passphrase to decrypt locally.

## 2. Zero-knowledge design

"Zero-knowledge" here means the server stores only ciphertext
(scrambled data) plus the wrapped keys needed to unlock it, and never
sees plaintext or the passphrase. Encryption and decryption happen on
the user's device. Analogy: the server rents you a locked safe-deposit
box; it holds the box, you hold the only key.

Consequences, all of which must be told to users plainly:

- A server breach leaks ciphertext, not readable secrets. (Metadata —
  account email, item counts, sizes, timestamps — may still leak.)
- The operator **cannot read** the vault, even if asked, subpoenaed,
  or compromised. That is the point.
- The operator also **cannot recover** it. "Forgot my passphrase"
  means the data is gone unless the user kept a recovery key/backup
  (§7). There is no reset email for math.
- The server can still delete or withhold ciphertext, and a malicious
  server could serve tampered web code that steals the passphrase as
  it's typed. Zero-knowledge protects data at rest on the server; it
  does not make a hostile server harmless. Native apps / pinned code
  reduce that risk; a web vault should state it honestly.

## 3. Hashing vs encryption vs signing

Three different tools; novices mix them up constantly.

- **Hashing** is a one-way fingerprint. Same input → same fingerprint;
  you cannot reverse it. Used to *check* a secret without storing it:
  store the hash, hash what the user presents, compare. Analogy: a
  wax impression you compare seals against — it can't be turned back
  into the seal. In this repo: session and agent tokens are stored
  only as SHA-256 hashes (`hashToken` in `src/lib/server/crypto.ts`),
  so a database leak doesn't hand out usable tokens. Fast hashes like
  SHA-256 are fine for high-entropy random tokens; they are **not**
  fine for human passwords (§4).
- **Encryption** is reversible scrambling with a key: lock with the
  key, unlock with the key. Used to *read the data back later*.
- **Signing** proves origin and integrity without hiding the content:
  anyone with the public key can verify, only the private-key holder
  could have signed. Passkey login is signing (§1). Analogy: a
  signature on a letter everyone may read.

## 4. Key derivation: turning a passphrase into a key, slowly

Humans pick low-entropy passphrases; attackers guess billions per
second on GPUs. Two defenses:

- **Slow, memory-hard hashing (a KDF):** scrypt, Argon2id, or
  PBKDF2 (older, prefer the first two) deliberately take ~0.1–1 second
  and significant memory per attempt. That cost is invisible at login
  and brutal for mass guessing. This repo hashes login passwords with
  scrypt (N=65536, r=8, p=1) in `crypto.ts`; a vault passphrase key
  should be derived the same way, in the browser, with parameters as
  strong as the slowest target device tolerates.
- **Salt:** a unique random value per user (and per key), stored
  openly next to the ciphertext. It makes identical passphrases
  produce different keys and defeats precomputed rainbow tables. The
  salt is not secret; uniqueness is what matters. Never reuse one
  global salt.

Honest limit: a KDF multiplies guessing cost; it does not rescue a
weak passphrase. "password123" falls anyway, just slower. Long
passphrases (several random words) beat short complex ones.

Comparisons of secrets/hashes must be constant-time
(`timingSafeEqual` in `crypto.ts`) so response timing doesn't leak
how many bytes matched.

## 5. Encrypting the vault: AES-GCM, nonces, key wrapping

**Authenticated encryption.** Use AES-256-GCM (or XChaCha20-Poly1305)
from a vetted library / WebCrypto — never invent a cipher. "Authenticated"
means decryption fails loudly if ciphertext was tampered with, instead
of silently producing altered plaintext. Plain AES without
authentication (ECB/CBC alone) is a novice trap.

**IV / nonce — never reuse.** Every encryption under the same key
needs a fresh, random, unique nonce (96-bit for GCM). Reusing a nonce
with the same key in GCM is catastrophic: it can leak the
authentication key and expose the XOR of the two plaintexts. Generate
the nonce with a CSPRNG (`crypto.getRandomValues` / `randomBytes`),
store it next to the ciphertext (it isn't secret), and never derive
it from a counter you might reset or from the plaintext.

**Key wrapping (envelope encryption).** Don't encrypt data directly
with the passphrase-derived key. Instead:

1. Generate a random **vault key** once.
2. Encrypt items with the vault key (fresh nonce each).
3. **Wrap** (encrypt) the vault key with the passphrase-derived key;
   store the wrapped blob on the server.

Analogy: the vault key is the safe key; the passphrase manufactures a
key to the small lockbox the safe key sits in. Payoff: changing the
passphrase only re-wraps one small blob, not the whole vault; and the
same vault key can be wrapped several ways — passphrase, recovery key,
PRF (§below) — each an independent way in.

**Shared / organisation keys** use the same trick per member: a random
org key encrypts shared items; the org key is wrapped separately for
each member (with their vault key, or encrypted to their public key).
Removing a member means rotating the org key and re-wrapping for the
rest — and honestly, anything they already decrypted stays decrypted;
rotation protects future data, not the past.

**WebAuthn PRF unlock.** The PRF extension lets an authenticator
derive a stable secret from a salt during a passkey ceremony; that
secret can be run through a KDF and used to wrap/unwrap the vault
key — passkey tap opens the vault, no passphrase typing. Trade-offs:
authenticator/platform support is uneven (not every passkey provider
exposes PRF, and synced passkeys may behave differently across
devices); losing all enrolled authenticators loses that unlock path,
so a passphrase or recovery-key wrap must remain as fallback; and it
ties decryption to device possession + biometric/PIN, which is
convenient but a different threat model than a memorised passphrase.
Offer PRF as an additional wrap, never the only one. (Not implemented
in this template.)

## 6. Public/private keys, TLS, and encryption at rest

**Asymmetric (public/private) keys:** what the public key encrypts,
only the private key decrypts; what the private key signs, anyone can
verify with the public key. Passkeys (§1), TLS certificates, and
sharing a wrapped key to another user all use this. Private keys are
the crown jewels: generate on-device, never transmit, back up only
encrypted.

**TLS (in transit)** protects data between browser and server from
network eavesdroppers and tampering, and authenticates the server by
certificate. It does nothing once data arrives: the server sees
plaintext. **Encryption at rest** protects stored data (disk/database
theft) but, if the server holds the keys, not against the server
itself or an attacker who compromises the running app. Zero-knowledge
(§2) is the stronger claim: keys never reach the server at all. State
which of the three you actually provide; "encrypted" alone is
marketing, not a spec.

In this template today: TLS is provided by the hosting platform
(Vercel) in production; passwords are scrypt-hashed, tokens
SHA-256-hashed, passkey public keys stored (`crypto.ts`,
`passkeys.ts`, `auth.ts`, `mcp.ts`). Application data in the store is
**not** end-to-end encrypted — an app needing a vault must add §2/§5.

## 7. Backup and recovery implications

- Zero-knowledge ⇒ recovery is the user's job. Provide a generated
  **recovery key** (high-entropy, shown once, wraps the vault key as
  an alternate wrap) and tell users to store it offline. Test the
  restore path; an untested backup is a hope.
- Backups of ciphertext are safe to store widely (they're useless
  without a wrap key) — back them up generously, including wrapped-key
  blobs and salts/KDF parameters, or the ciphertext is undecryptable
  even with the passphrase.
- Version your crypto format (algorithm, KDF params, format version
  stored with the blob) so parameters can be strengthened later
  without breaking old vaults.
- Account recovery (email reset) can restore *access to the account*;
  it must never silently restore *decryption*, or the design isn't
  zero-knowledge. Say so in the UI before users need it.

## 8. Common novice mistakes

- Rolling your own crypto (custom cipher/KDF/protocol). Use WebCrypto
  / libsodium / platform libraries, standard constructions only.
- Storing plaintext "temporarily" — in the database, logs, analytics,
  error reports, or localStorage. Secrets in logs are secrets leaked.
- Logging passphrases, keys, tokens, or decrypted items, even at debug
  level; audit logs record *events*, never secret values (see
  `src/lib/server/audit.ts` usage).
- Weak or reused passphrase; reusing the login password as the vault
  passphrase when the server could see one of them.
- Fast hash (plain SHA-256/MD5) for passwords/passphrases; missing or
  global salt; home-made "stretching" loops.
- Reusing a GCM nonce, or a key across purposes (derive separate
  subkeys per purpose with HKDF and distinct labels).
- Encrypting without authentication; accepting tampered ciphertext.
- Sending the passphrase or derived key to the server "just to check"
  — check locally by attempting to unwrap; success is the check.
- Comparing secrets with `==` (timing leak) instead of constant-time.
- Randomness from `Math.random()` — always a CSPRNG
  (`randomBytes`/`getRandomValues`, as in `crypto.ts`).
- Overclaiming: "military-grade", "unhackable", "zero-knowledge" when
  the server holds keys. Honest limits build more trust than slogans.

## 9. Per-agent vaults: owner recovery wrap + share-to-agent

Agents need secrets too — and the worst way to give them one is a
human's password or a copy of the human vault. The pattern (from the
passwords app's agent access), implemented as a seam in
`src/lib/server/agentVault.ts` with tools in `tools.ts`:

- **Separate identity per agent.** One agent, one purpose, one
  namespace, scoped + expiring + revocable token (hashed at rest).
  The agent's encrypted namespace is **unreachable from the human
  vault**, and no agent tool can reach human-vault items.
- **Share explicitly, per item.** The owner encrypts client-side with
  a fresh item key (§5), wraps that key **for the agent**, and wraps
  it again **for owner recovery**. The label is encrypted with the
  item key as well (`labelCiphertext`) — a plaintext label would leak
  what the secret is for. Only ciphertext, nonce, and the two wraps
  reach the server (`POST /api/vault/share`), and only the creating
  admin (or another admin) may share into that agent's vault. The recovery
  wrap is mandatory — sharing must never strand the owner if the
  agent identity or token is lost, revoked, or expires.
- **Agent reads narrowly.** `vault_list` returns metadata only;
  `vault_get` returns ciphertext + nonce + the agent wrap, never the
  owner recovery wrap. Another agent (or a non-owner) gets the same
  404 as a missing item, so existence doesn't leak across namespaces.
- **Audit without secrets.** Share/read/unshare events log item ids
  only — never labels, ciphertext, wraps, or plaintext.
- **Cutting access.** Unshare deletes the agent's copy; revoking or
  expiring the token cuts reads instantly; owner recovery still
  works. Honest limit (§5): anything already decrypted stays
  decrypted — unshare/rotation protects the future, not the past.

Operator how-to: `docs/MCP.md` §4. Tests: `tests/agent-vault.test.ts`
(isolation, recovery-wrap non-disclosure, gating, audit hygiene).

## 10. Where each concept lives in this repo

| Concept | Where | Status |
| --- | --- | --- |
| Passkey identity (signing, public key stored) | `src/lib/server/passkeys.ts`, `src/app/api/auth/passkey/*` | implemented |
| Password hashing (scrypt + per-user salt) | `hashPassword`/`verifyPassword`, `src/lib/server/crypto.ts` | implemented |
| Token hashing (SHA-256, hashed at rest) | `hashToken`; sessions in `auth.ts`, agent tokens in `mcp.ts` | implemented |
| CSPRNG ids/tokens, constant-time compare | `newId`/`newToken`, `timingSafeEqual` in `crypto.ts` | implemented |
| TLS in transit | hosting platform (Vercel) + HTTPS origins for passkeys | platform |
| Per-agent vault seam (ciphertext + agent/owner-recovery wraps, isolation, audit) | `src/lib/server/agentVault.ts`, `vault_list`/`vault_get` tools | implemented (§9) |
| Human zero-knowledge vault, client AES-GCM, nonces | — | **not implemented**; follow §2/§5 |
| Key wrapping (passphrase / org / recovery) | agent/owner-recovery wraps stored opaquely (§9); client wrap/unwrap not shipped | partial; follow §5/§7 |
| WebAuthn PRF unlock | — | **not implemented**; trade-offs in §5 |
| Agent token "wrapping" | tokens are hashed, not wrapped — server never needs the raw token back | by design |

Tests proving the implemented half: `tests/auth.test.ts` (hashed
sessions, admin denial), `tests/mcp.test.ts` (token auth/scoping),
`tests/agent-vault.test.ts` (per-agent isolation, recovery wrap,
expiry).
A vault feature must add tests for: wrong passphrase fails to unwrap,
tampered ciphertext fails authentication, nonce uniqueness across
encryptions, passphrase change re-wraps without re-encrypting items,
and recovery-key restore.
