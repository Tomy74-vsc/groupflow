// Preload only into the disposable local test server. Never configure the app with this module.
const config = process.env;
if (config.INQUIRY_HOSTNAME !== "fixture.invalid" || config.INQUIRY_SECRET !== "fixture"
    || new URL(config.INQUIRY_DATABASE_URL).hostname !== "127.0.0.1")
  throw new Error("The inquiry verifier fixture requires loopback SQL and synthetic configuration");

const original = globalThis.fetch;
globalThis.fetch = function localFetch(url, options) {
  const target = new URL(typeof url === "string" || url instanceof URL ? url : url.url);
  if (target.href === "https://challenges.cloudflare.com/turnstile/v0/siteverify") {
    const token = options.body.get("response");
    return Promise.resolve(Response.json({ success: /^synthetic-local-[a-f0-9-]{36}$/.test(token),
      action: "group_inquiry", hostname: "fixture.invalid" }));
  }
  if (target.hostname !== "127.0.0.1") throw new Error("External fetch disabled in fixture");
  return original(url, options);
};
