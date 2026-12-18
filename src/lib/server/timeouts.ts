/**
 * Bounded waits (models-hang lesson): every DB/provider call in a
 * request path gets a deadline. An unbounded await on a cold start
 * hangs the whole UI (the model picker spun forever); a bounded one
 * fails fast with a typed error the UI can show with a Retry button.
 */
import { HttpError } from "./http";

export class TimeoutError extends HttpError {
  constructor(what: string, ms: number) {
    super(504, `${what} timed out after ${ms}ms`, "timeout");
    this.name = "TimeoutError";
  }
}

/** Race a promise against a deadline; rejects with TimeoutError. */
export async function withTimeout<T>(what: string, ms: number, work: Promise<T> | (() => Promise<T>)): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      typeof work === "function" ? work() : work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new TimeoutError(what, ms)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** True for AbortSignal.timeout / fetch abort rejections. */
export function isAbortError(e: unknown): boolean {
  return e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
}
