export class HttpError extends Error {
  constructor(public status: number, message: string, public code = "error") {
    super(message);
  }
}
export function jsonError(e: unknown): Response {
  if (e instanceof HttpError)
    return Response.json({ error: e.message, code: e.code }, { status: e.status });
  return Response.json({ error: "Internal error", code: "internal" }, { status: 500 });
}
export function cookieValue(req: Request, name: string): string | undefined {
  const header = req.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k !== name) continue;
    // A malformed %-escape must read as "no cookie", not throw a 500.
    try { return decodeURIComponent(v.join("=")); } catch { return undefined; }
  }
  return undefined;
}
/**
 * Every route expects a JSON object body. `null`, arrays and bare
 * primitives are valid JSON but would make `body.field` throw a
 * TypeError (a 500), so they are refused here with a 400.
 */
export async function readJson<T>(req: Request): Promise<T> {
  let body: unknown;
  try { body = await req.json(); }
  catch { throw new HttpError(400, "Invalid JSON body", "bad_json"); }
  if (body === null || typeof body !== "object" || Array.isArray(body))
    throw new HttpError(400, "JSON body must be an object", "bad_json");
  return body as T;
}
