import { audit } from "./audit";
import { config } from "./config";
import { hashPassword, hashToken, newId, newToken, verifyPassword } from "./crypto";
import { cookieValue, HttpError } from "./http";
import { store, type Role, type User } from "./store";

export const SESSION_COOKIE = "dcg_session";
const SESSION_TTL_MS = 7 * 24 * 3600_000;

export function publicUser(u: User) {
  return { id: u.id, email: u.email, name: u.name, role: u.role };
}

export function register(email: string, password: string, name = ""): { user: User; sessionToken: string } {
  email = email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, "Invalid email", "bad_email");
  if (password.length < 10) throw new HttpError(400, "Password must be at least 10 characters", "weak_password");
  // Closed registration is checked first so a closed instance does not
  // reveal which emails already have accounts (409 vs 403).
  const isFirst = store.users.size === 0;
  if (!isFirst && !config.allowSignup) throw new HttpError(403, "Registration is closed", "signup_closed");
  if ([...store.users.values()].some((u) => u.email === email))
    throw new HttpError(409, "An account with that email already exists", "exists");
  const user: User = {
    id: newId("usr_"), email, name: name || email.split("@")[0]!,
    role: isFirst ? "admin" : "user",
    passwordHash: hashPassword(password), createdAt: Date.now(),
  };
  store.users.set(user.id, user);
  audit(user.id, "auth.register", user.role);
  return { user, sessionToken: createSession(user.id) };
}

/**
 * Lazily-built hash of a random password, verified against when the
 * email is unknown (or the account has no password) so every refusal
 * costs one scrypt run: response time no longer reveals which emails
 * have accounts.
 */
let dummyHash: string | undefined;
function verifyAgainstDummy(password: string): false {
  dummyHash ??= hashPassword(newToken());
  verifyPassword(password, dummyHash);
  return false;
}

export function login(email: string, password: string): { user: User; sessionToken: string } {
  const user = [...store.users.values()].find((u) => u.email === email.trim().toLowerCase());
  // Same refusal, and the same work, for unknown email and wrong password.
  const ok = user?.passwordHash ? verifyPassword(password, user.passwordHash) : verifyAgainstDummy(password);
  if (!user || !ok) {
    audit(user?.id ?? "anonymous", "auth.login_failed");
    throw new HttpError(401, "Email or password is incorrect", "bad_credentials");
  }
  audit(user.id, "auth.login", "password");
  return { user, sessionToken: createSession(user.id) };
}

export function createSession(userId: string): string {
  const token = newToken();
  store.sessions.set(hashToken(token), { tokenHash: hashToken(token), userId, expiresAt: Date.now() + SESSION_TTL_MS });
  return token;
}
export function userForSession(token: string | undefined): User | null {
  if (!token) return null;
  const s = store.sessions.get(hashToken(token));
  if (!s || s.expiresAt < Date.now()) return null;
  return store.users.get(s.userId) ?? null;
}
export function logout(token: string | undefined): void {
  if (token) store.sessions.delete(hashToken(token));
}
export function sessionCookie(token: string, secure: boolean): string {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_MS / 1000}${secure ? "; Secure" : ""}`;
}

/** Server-side guards. Every protected route/page calls one of these. */
export function requireUser(req: Request): User {
  const user = userForSession(cookieValue(req, SESSION_COOKIE));
  if (!user) throw new HttpError(401, "Sign in required", "unauthenticated");
  return user;
}
export function requireRole(req: Request, ...roles: Role[]): User {
  const user = requireUser(req);
  if (!roles.includes(user.role)) {
    audit(user.id, "auth.forbidden", roles.join(","));
    throw new HttpError(403, "You don't have access to this", "forbidden");
  }
  return user;
}
export const requireAdmin = (req: Request): User => requireRole(req, "admin");
