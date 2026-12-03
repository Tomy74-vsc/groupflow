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

// Bound verifier work per server process. Failed proofs never reach the database admission counter.
let verificationWindowEnds = 0;
let started = 0;
let inFlight = 0;
export async function verifyWithLimit(check: () => Promise<boolean>) {
  const now = Date.now();
  if (now >= verificationWindowEnds) {
    verificationWindowEnds = now + 60_000;
    started = 0;
  }
  if (started >= 120 || inFlight >= 8) return 429;
  started++;
  inFlight++;
  try { return await check() ? 200 : 422; }
  finally { inFlight--; }
}

export async function submit(slug: string, input: unknown) {
  const config = configuration(slug);
  if (!config) return 404;
  const parsed = inquirySchema.safeParse(input);
  if (!parsed.success) return 422;
  const { email, guests, date, key, token } = parsed.data;
  const today = new Date().toISOString().slice(0, 10);
  if (date < today) return 422;
  const proofStatus = await verifyWithLimit(() => verify(token, config));
  if (proofStatus !== 200) return proofStatus;
  const db = database(config.url);
  const digest = createHash("sha256").update(token).digest("hex");
  const qualified = qualifies(guests, date, today, config.settings);
  const [result] = await db`select inquiry_private.submit(${slug}, ${key}, ${email}, ${guests}, ${date}, ${digest}, ${qualified}) as outcome`;
  if (result.outcome === "limited") return 429;
  return result.outcome === "accepted" ? 200 : 409;
}
