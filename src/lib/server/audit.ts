import { newId } from "./crypto";
import { store, type AuditEntry } from "./store";

/** Append-only audit log. Never put message bodies or secrets in `detail`. */
export function audit(actorId: string, action: string, detail = ""): AuditEntry {
  const entry = { id: newId("aud_"), at: Date.now(), actorId, action, detail };
  store.audit.push(entry);
  return entry;
}
export function listAudit(limit = 100): AuditEntry[] {
  return store.audit.slice(-limit).reverse();
}
