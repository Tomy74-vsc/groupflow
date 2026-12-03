import { createHash } from "node:crypto";
import postgres from "postgres";
import { getPublicGroupPage } from "../../app/r/[slug]/public-settings";
import { inquirySchema, qualifies } from "./validation";

export function configuration(slug: string) {
  const { INQUIRY_SLUG, INQUIRY_DATABASE_URL, INQUIRY_HOSTNAME, INQUIRY_SITE_KEY, INQUIRY_SECRET } = process.env;
  const page = getPublicGroupPage(slug);
  if (slug === INQUIRY_SLUG && page?.status === "active" && INQUIRY_DATABASE_URL && INQUIRY_HOSTNAME && INQUIRY_SITE_KEY && INQUIRY_SECRET)
    return { url: INQUIRY_DATABASE_URL, hostname: INQUIRY_HOSTNAME, siteKey: INQUIRY_SITE_KEY, secret: INQUIRY_SECRET, settings: page.groupSettings };
}

export const action = "group_inquiry";
export async function verify(token: string, config: { secret: string; hostname: string }, send = fetch) {
  const response = await send("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(4000),
    body: new URLSearchParams({ secret: config.secret, response: token }),
  });
  if (!response.ok) return false;
  const proof = await response.json();
  return proof?.success === true && proof.hostname === config.hostname && proof.action === action;
}

let db: ReturnType<typeof postgres> | undefined;
function database(url: string) {
  return db ??= postgres(url, { max: 3, connect_timeout: 3, idle_timeout: 10,
    connection: { statement_timeout: 4000, lock_timeout: 2000 } });
}

export async function activeIntake(slug: string, url: string) {
  try {
    const [result] = await database(url)`select inquiry_private.is_active(${slug}) as active`;
    return result.active === true;
  } catch { return false; }
}

export async function submit(slug: string, input: unknown) {
  const config = configuration(slug);
  if (!config) return 404;
  const parsed = inquirySchema.safeParse(input);
  if (!parsed.success) return 422;
  const { email, guests, date, key, token } = parsed.data;
  const today = new Date().toISOString().slice(0, 10);
  if (date < today) return 422;
  const db = database(config.url);
  const [attempt] = await db`select inquiry_private.reserve(${slug}) as allowed`;
  if (!attempt.allowed) return 429;
  if (!await verify(token, config)) return 422;
  const digest = createHash("sha256").update(token).digest("hex");
  const qualified = qualifies(guests, date, today, config.settings);
  const [result] = await db`select inquiry_private.submit(${slug}, ${key}, ${email}, ${guests}, ${date}, ${digest}, ${qualified}) as accepted`;
  return result.accepted ? 200 : 409;
}
