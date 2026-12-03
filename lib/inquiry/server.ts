import { createHash } from "node:crypto";
import postgres from "postgres";
import { getPublicGroupPage } from "../../app/r/[slug]/public-settings";
import { canonicalOrigin, installationLink, readPublication } from "./publication";
import { inquirySchema, qualifies } from "./validation";

export async function resolveGroupPage(slug: string, operatorTenant?: string) {
  const demo = getPublicGroupPage(slug);
  const { INQUIRY_DATABASE_URL: url, INQUIRY_HOSTNAME: hostname, INQUIRY_SITE_KEY: siteKey, INQUIRY_SECRET: secret } = process.env;
  const unavailable = { page: demo, admission: undefined, installation: undefined };
  if (!url || !hostname || !siteKey || !secret) return unavailable;
  const config = { url, hostname, siteKey, secret };
  if (demo) {
    if (demo.status !== "active" || slug !== process.env.INQUIRY_SLUG || !await activeIntake(slug, url)) return unavailable;
    return { page: demo, admission: { ...config, settings: demo.groupSettings, selector: slug }, installation: undefined };
  }
  const origin = canonicalOrigin(process.env.GF_PUBLIC_ORIGIN, hostname);
  if (!origin) return unavailable;
  const entry = await readPublication(slug);
  if (!entry) return unavailable;
  const selector = slug + "@" + entry.revision;
  if (!await activeIntake(operatorTenant ? selector + "@" + operatorTenant : selector, url)) return unavailable;
  const { name, palette, description, groupSettings } = entry;
  return {
    page: { status: "active" as const, branding: { name, palette }, description, groupSettings },
    admission: { ...config, settings: groupSettings, selector },
    installation: installationLink(origin, slug),
  };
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
  const { admission: config } = await resolveGroupPage(slug);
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
  return db.begin(async tx => {
    if (config.selector !== slug) {
      const [gate] = await tx`select inquiry_private.is_active(${config.selector}) as active`;
      if (!gate.active) return 404;
    }
    const [result] = await tx`select inquiry_private.submit(${slug}, ${key}, ${email}, ${guests}, ${date}, ${digest}, ${qualified}) as outcome`;
    if (result.outcome === "limited") return 429;
    return result.outcome === "accepted" ? 200 : 409;
  });
}
