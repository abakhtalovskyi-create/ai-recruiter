/** Minimal Telegram Bot API client: just the calls we use, over fetch. */
export type Call = <T = unknown>(method: string, params?: Record<string, unknown>) => Promise<T>;

export interface InlineButton { text: string; callback_data?: string; url?: string }
export type Keyboard = { inline_keyboard: InlineButton[][] };

export function telegram(token: string, f: typeof fetch = fetch): Call {
  return async <T>(method: string, params: Record<string, unknown> = {}) => {
    const r = await f(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(method === "getUpdates" ? 60_000 : 20_000),
    });
    const body = (await r.json()) as { ok: boolean; result?: T; description?: string; parameters?: { retry_after?: number } };
    if (!body.ok) {
      const e = new Error(`telegram ${method}: ${body.description ?? r.status}`) as Error & { retryAfter?: number; status?: number };
      e.retryAfter = body.parameters?.retry_after;
      e.status = r.status;
      throw e;
    }
    return body.result as T;
  };
}

export interface Update {
  update_id: number;
  message?: { message_id: number; chat: { id: number; type: string }; from?: { first_name?: string; language_code?: string }; text?: string };
  callback_query?: { id: string; data?: string; message?: { message_id: number; chat: { id: number } } };
}
