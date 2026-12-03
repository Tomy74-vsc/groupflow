// Loaded after inquiry-verifier.cjs. All other requests retain its loopback guard.
const original = globalThis.fetch;
globalThis.fetch = function transport(input, init) {
  if (input === "https://api.resend.com/emails") {
    if (process.env.RESEND_API_KEY !== "fixture" || new URL(process.env.DELIVERY_DATABASE_URL).hostname !== "127.0.0.1")
      throw Error("Expected disposable worker");
    return original("http://127.0.0.1:3111/emails", {
      method: "POST", headers: { "Idempotency-Key": new Headers(init.headers).get("Idempotency-Key") },
      body: init.body, signal: init.signal,
    });
  }
  return original(input, init);
};
