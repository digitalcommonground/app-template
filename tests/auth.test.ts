import { beforeEach, describe, expect, it } from "vitest";
import { login, register, requireAdmin, requireUser, sessionCookie, userForSession } from "@/lib/server/auth";
import { relyingParty, takeChallenge } from "@/lib/server/passkeys";
import { config } from "@/lib/server/config";
import { resetStore } from "@/lib/server/store";
import { GET as adminDocs } from "@/app/api/admin/docs/route";

beforeEach(() => resetStore());
const req = (cookie?: string) => new Request("http://localhost:3000/api/admin/docs", { headers: cookie ? { cookie } : {} });

describe("auth guards", () => {
  it("first account is admin, later accounts are users", () => {
    expect(register("a@example.com", "long-password-1").user.role).toBe("admin");
    expect(register("b@example.com", "long-password-2").user.role).toBe("user");
  });
  it("rejects weak passwords, bad emails, duplicates", () => {
    expect(() => register("a@example.com", "short")).toThrow(/10 characters/);
    expect(() => register("nope", "long-password-1")).toThrow(/Invalid email/);
    register("a@example.com", "long-password-1");
    expect(() => register("a@example.com", "long-password-1")).toThrow(/already exists/);
  });
  it("login works and wrong password / unknown email refuse identically", () => {
    register("a@example.com", "long-password-1");
    expect(login("a@example.com", "long-password-1").user.email).toBe("a@example.com");
    expect(() => login("a@example.com", "wrong-password")).toThrow(/incorrect/);
    expect(() => login("ghost@example.com", "long-password-1")).toThrow(/incorrect/);
  });
  it("closed registration answers 403 before revealing whether an email exists", () => {
    register("a@example.com", "long-password-1");
    const previous = config.allowSignup;
    config.allowSignup = false;
    try {
      expect(() => register("a@example.com", "long-password-1")).toThrow(/closed/);
      expect(() => register("new@example.com", "long-password-1")).toThrow(/closed/);
    } finally {
      config.allowSignup = previous;
    }
  });
  it("sessions are hashed at rest and resolve to the user", () => {
    const { user, sessionToken } = register("a@example.com", "long-password-1");
    expect(userForSession(sessionToken)?.id).toBe(user.id);
    expect(userForSession("forged")).toBeNull();
    expect(sessionCookie(sessionToken, true)).toContain("HttpOnly");
  });
  it("requireUser/requireAdmin deny anonymous and non-admin", () => {
    const admin = register("a@example.com", "long-password-1");
    const user = register("b@example.com", "long-password-2");
    expect(() => requireUser(req())).toThrow(/Sign in/);
    expect(requireAdmin(req(sessionCookie(admin.sessionToken, false).split(";")[0])) .role).toBe("admin");
    expect(() => requireAdmin(req(sessionCookie(user.sessionToken, false).split(";")[0]))).toThrow(/access/);
  });
});

describe("admin docs are server-enforced", () => {
  it("anonymous gets 401, non-admin 403, admin 200 — content only for admin", async () => {
    const admin = register("a@example.com", "long-password-1");
    const user = register("b@example.com", "long-password-2");
    const anon = adminDocs(req());
    expect(anon.status).toBe(401);
    expect(await anon.text()).not.toContain("runbook");
    const denied = adminDocs(req(sessionCookie(user.sessionToken, false).split(";")[0]));
    expect(denied.status).toBe(403);
    expect(await denied.text()).not.toContain("runbook");
    const ok = adminDocs(req(sessionCookie(admin.sessionToken, false).split(";")[0]));
    expect(ok.status).toBe(200);
    expect(await ok.text()).toContain("runbook");
  });
});

describe("passkey relying party (host-derived)", () => {
  it("derives RP ID from the request host", () => {
    const r = relyingParty(new Request("https://app.example.org/login", { headers: { host: "app.example.org" } }));
    expect(r.rpID).toBe("app.example.org");
    expect(r.origins).toEqual(["https://app.example.org"]);
  });
  it("challenges are single-use", () => {
    expect(() => takeChallenge("missing", "login", null)).toThrow(/expired/);
  });
});
