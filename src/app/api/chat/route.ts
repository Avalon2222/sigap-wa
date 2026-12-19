import { askModel, readContext } from "@/lib/ai";
import type { Turn } from "@/lib/ai";
import { LIMIT_PER_WINDOW, originAllowed, rateLimit } from "@/lib/guard";
import type { ChatApiReply } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_HISTORY = 12;
const MAX_LENGTH = 600;

function json(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
}

/**
 * The AI mode of the assistant. Answers with the model's reply and the actions it
 * proposes; the browser applies them with the shop engine. Without GROQ_API_KEY,
 * or when every model is busy, it answers "unavailable" and the browser's quick
 * mode replies instead. Nothing is stored or logged except how the answer was made.
 */
export async function POST(request: Request) {
  if (!originAllowed(request.headers)) return json(403, { error: "forbidden" });

  const ip = (request.headers.get("x-forwarded-for") || "").split(",")[0]!.trim() || "anon";
  const quota = rateLimit(ip);
  const quotaHeaders = { "RateLimit-Limit": String(LIMIT_PER_WINDOW), "RateLimit-Remaining": String(quota.remaining), "RateLimit-Reset": String(quota.resetSeconds) };
  if (quota.blocked) return json(200, { mode: "unavailable", reason: "rate_limit" } satisfies ChatApiReply, quotaHeaders);

  let body: Record<string, unknown>;
  try {
    const raw = await request.text();
    if (raw.length > 30_000) throw new Error("too large");
    body = JSON.parse(raw || "{}");
  } catch {
    return json(400, { error: "bad_request" }, quotaHeaders);
  }

  const history: Turn[] = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m): m is Turn => Boolean(m) && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-MAX_HISTORY)
    .map((m) => ({ role: m.role, content: m.content.slice(0, m.role === "user" ? MAX_LENGTH : 1200) }));
  const last = history[history.length - 1];
  if (!last || last.role !== "user" || !last.content.trim()) return json(400, { error: "bad_request" }, quotaHeaders);

  const key = process.env.GROQ_API_KEY || process.env.CHAT_API_KEY;
  if (!key) return json(200, { mode: "unavailable", reason: "no_key" } satisfies ChatApiReply, quotaHeaders);

  const started = Date.now();
  const result = await askModel(key, history, readContext(body, Date.now()));
  console.info("[chat]", JSON.stringify({ mode: result.reply ? "ai" : "quick", model: result.model || null, attempts: result.attempts, actions: result.actions.map((a) => a.type), ms: Date.now() - started }));

  if (!result.reply) return json(200, { mode: "unavailable", reason: "busy" } satisfies ChatApiReply, quotaHeaders);
  return json(200, { mode: "ai", reply: result.reply, actions: result.actions, model: result.model! } satisfies ChatApiReply, quotaHeaders);
}
