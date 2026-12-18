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
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return undefined;
}
export async function readJson<T>(req: Request): Promise<T> {
  try { return (await req.json()) as T; }
  catch { throw new HttpError(400, "Invalid JSON body", "bad_json"); }
}
