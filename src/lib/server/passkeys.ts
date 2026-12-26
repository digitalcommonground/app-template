/**
 * Passkeys (WebAuthn) via SimpleWebAuthn. RP ID is derived per request
 * host (llm-chat PR #12 pattern): a passkey is bound to one registrable
 * domain, so app.example.org and app.vercel.app cannot share an RP ID —
 * use the configured RP ID only when it covers the host, else the host.
 */
import {
  generateAuthenticationOptions, generateRegistrationOptions,
  verifyAuthenticationResponse, verifyRegistrationResponse,
  type AuthenticationResponseJSON, type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { audit } from "./audit";
import { createSession } from "./auth";
import { config } from "./config";
import { newId } from "./crypto";
import { HttpError } from "./http";
import { store, type User } from "./store";

const CHALLENGE_TTL_MS = 5 * 60_000;

export function relyingParty(req: Request): { rpID: string; origins: string[]; rpName: string } {
  const url = new URL(req.url);
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || url.protocol.replace(":", "");
  const host = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || req.headers.get("host") || url.host;
  const origin = `${proto}://${host}`;
  if (config.webauthnOrigins.length && !config.webauthnOrigins.includes(origin))
    throw new HttpError(400, `Passkeys are not enabled for ${origin}. Add it to WEBAUTHN_ORIGINS.`, "origin_not_allowed");
  const hostname = host.split(":")[0]!;
  const rp = config.webauthnRpId;
  const rpID = rp && (hostname === rp || hostname.endsWith(`.${rp}`)) ? rp : hostname;
  return { rpID, origins: [origin], rpName: config.appName };
}

function saveChallenge(kind: "register" | "login", challenge: string, userId: string | null): string {
  const id = newId("chl_");
  store.challenges.set(id, { id, kind, challenge, userId, expiresAt: Date.now() + CHALLENGE_TTL_MS });
  return id;
}
/** Single-use: read deletes. */
export function takeChallenge(id: string, kind: "register" | "login", userId: string | null): string {
  const row = store.challenges.get(id);
  store.challenges.delete(id);
  if (!row || row.kind !== kind || row.expiresAt < Date.now() || (userId !== null && row.userId !== userId))
    throw new HttpError(400, "The passkey request expired. Try again.", "challenge_invalid");
  return row.challenge;
}

export async function registrationOptions(user: User, req: Request) {
  const { rpID, rpName } = relyingParty(req);
  const existing = [...store.passkeys.values()].filter((p) => p.userId === user.id);
  const options = await generateRegistrationOptions({
    rpName, rpID, userName: user.email, userDisplayName: user.name,
    userID: new TextEncoder().encode(user.id), attestationType: "none",
    excludeCredentials: existing.map((p) => ({ id: p.id })),
    authenticatorSelection: { residentKey: "required", userVerification: "preferred" },
  });
  return { options, challengeId: saveChallenge("register", options.challenge, user.id) };
}

export async function finishRegistration(user: User, req: Request, challengeId: string, response: RegistrationResponseJSON, name = "Passkey") {
  const { rpID, origins } = relyingParty(req);
  const expectedChallenge = takeChallenge(challengeId, "register", user.id);
  const verification = await verifyRegistrationResponse({
    response, expectedChallenge, expectedOrigin: origins, expectedRPID: rpID,
  });
  if (!verification.verified || !verification.registrationInfo)
    throw new HttpError(400, "Passkey registration could not be verified", "passkey_invalid");
  const cred = verification.registrationInfo.credential;
  // Credential IDs are global keys: never let a registration overwrite
  // a passkey that is already stored (another user's, or this user's).
  if (store.passkeys.has(cred.id))
    throw new HttpError(409, "That passkey is already registered", "passkey_exists");
  const passkey = {
    id: cred.id, userId: user.id,
    publicKey: Buffer.from(cred.publicKey).toString("base64url"),
    counter: cred.counter, transports: cred.transports ?? [], name, createdAt: Date.now(),
  };
  store.passkeys.set(passkey.id, passkey);
  audit(user.id, "auth.passkey_registered");
  return { id: passkey.id, name: passkey.name };
}

export async function authenticationOptions(req: Request) {
  const { rpID } = relyingParty(req);
  const options = await generateAuthenticationOptions({ rpID, userVerification: "preferred" });
  return { options, challengeId: saveChallenge("login", options.challenge, null) };
}

export async function finishAuthentication(req: Request, challengeId: string, response: AuthenticationResponseJSON) {
  const { rpID, origins } = relyingParty(req);
  const expectedChallenge = takeChallenge(challengeId, "login", null);
  const passkey = store.passkeys.get(response.id);
  if (!passkey) throw new HttpError(401, "Unknown passkey", "passkey_unknown");
  const verification = await verifyAuthenticationResponse({
    response, expectedChallenge, expectedOrigin: origins, expectedRPID: rpID,
    credential: {
      id: passkey.id,
      publicKey: new Uint8Array(Buffer.from(passkey.publicKey, "base64url")),
      counter: passkey.counter,
    },
  });
  if (!verification.verified) throw new HttpError(401, "Passkey sign-in failed", "passkey_invalid");
  passkey.counter = verification.authenticationInfo.newCounter;
  const user = store.users.get(passkey.userId);
  if (!user) throw new HttpError(401, "Account no longer exists", "passkey_unknown");
  audit(user.id, "auth.login", "passkey");
  return { user, sessionToken: createSession(user.id) };
}

export function listPasskeys(userId: string) {
  return [...store.passkeys.values()].filter((p) => p.userId === userId)
    .map((p) => ({ id: p.id, name: p.name, createdAt: p.createdAt }));
}
