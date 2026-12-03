import { createHash, timingSafeEqual } from "node:crypto";
import postgres from "postgres";
import { deliver } from "./resend";
import { templates } from "./templates";

let db: ReturnType<typeof postgres> | undefined;
export async function retryOne(send = fetch) {
  const { DELIVERY_DATABASE_URL: url, NOTIFICATION_FROM: sender, RESEND_API_KEY: credential } = process.env;
  if (!url || !sender || !credential) throw new Error("Delivery unavailable");
  db ??= postgres(url, { max: 2, connect_timeout: 3, idle_timeout: 10, connection: { statement_timeout: 4000 } });
  const started = performance.now();
  const [item] = await db`select * from inquiry_private.claim_notification(${sender}, ${db.json(templates)})`;
  if (!item || performance.now() - started + 5000 >= item.remaining_ms) return;
  await db.begin(async tx => {
    const [gate] = await tx`select inquiry_private.finish_notification(${item.ownership}, 'start', 0) as allowed`;
    if (!gate.allowed || performance.now() - started + 5000 >= item.remaining_ms) return;
    const result = await deliver(item.delivery_key, item.body, credential, send);
    await tx`select inquiry_private.finish_notification(${item.ownership}, ${result.outcome}, ${result.delay})`;
  });
}

export async function handleRetry(request: Request, run = retryOne) {
  const secret = process.env.NOTIFICATION_RETRY_SECRET;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  if (!secret || !timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`)))
    return new Response(null, { status: 401 });
  try {
    await run();
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
