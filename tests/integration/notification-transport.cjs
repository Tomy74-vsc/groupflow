// Preload only in a disposable Next server. Reject all other external fetches.
const { DELIVERY_DATABASE_URL, NOTIFICATION_FROM, RESEND_API_KEY } = process.env;
if (new URL(DELIVERY_DATABASE_URL).hostname !== "127.0.0.1" ||
    NOTIFICATION_FROM !== "from@example.invalid" || RESEND_API_KEY !== "fixture") {
  throw new Error("Synthetic loopback configuration required");
}
const original = globalThis.fetch;
const accepted = new Map();
globalThis.fetch = async function notificationFixture(input, init) {
  const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  if (url.href === "https://api.resend.com/emails") {
    const key = new Headers(init.headers).get("Idempotency-Key");
    const payload = JSON.parse(init.body);
    if (!key || payload.to !== "guest@example.invalid" || !payload.text || payload.from !== NOTIFICATION_FROM)
      throw new Error("Unexpected fixture");
    if (process.env.GF10_LOOPBACK_TRANSPORT === "1") {
      return original("http://127.0.0.1:3111/emails", {
        method: "POST", headers: { "Idempotency-Key": key }, body: init.body, signal: init.signal,
      });
    }
    if (!accepted.has(key)) {
      accepted.set(key, init.body);
      throw new Error("Simulated response loss after acceptance");
    }
    return accepted.get(key) === init.body
      ? Response.json({ id: "synthetic-delivery" })
      : Response.json({ name: "invalid_idempotent_request" }, { status: 409 });
  }
  if (url.hostname !== "127.0.0.1") throw new Error("External fetch disabled");
  return original(input, init);
};
