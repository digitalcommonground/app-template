import { beforeEach, describe, expect, it, vi } from "vitest";

// Only verification is stubbed: options generation and challenge
// handling run for real, so the test exercises finishRegistration's
// own bookkeeping, not SimpleWebAuthn's cryptography.
vi.mock("@simplewebauthn/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@simplewebauthn/server")>();
  return {
    ...actual,
    verifyRegistrationResponse: vi.fn(async () => ({
      verified: true,
      registrationInfo: {
        credential: { id: "cred-shared-id", publicKey: new Uint8Array([1, 2, 3]), counter: 0, transports: [] },
      },
    })),
  };
});

import { register } from "@/lib/server/auth";
import { finishRegistration, registrationOptions } from "@/lib/server/passkeys";
import { resetStore, store } from "@/lib/server/store";

beforeEach(() => resetStore());
const req = () => new Request("http://localhost:3000/api/auth/passkey/register/verify", { headers: { host: "localhost:3000" } });

async function registerPasskeyFor(user: Parameters<typeof registrationOptions>[0]) {
  const { challengeId } = await registrationOptions(user, req());
  return finishRegistration(user, req(), challengeId, {} as never, "Key");
}

describe("passkey registration", () => {
  it("never overwrites a credential ID that is already stored", async () => {
    const { user: victim } = register("victim@example.com", "long-password-1");
    const { user: attacker } = register("attacker@example.com", "long-password-2");
    await registerPasskeyFor(victim);
    expect(store.passkeys.get("cred-shared-id")?.userId).toBe(victim.id);
    await expect(registerPasskeyFor(attacker)).rejects.toThrow(/already registered/);
    expect(store.passkeys.get("cred-shared-id")?.userId).toBe(victim.id);
  });
});
