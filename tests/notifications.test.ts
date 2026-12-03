import { afterEach, expect, it, vi } from "vitest";
import { POST } from "../app/api/notifications/retry/route";
import { deliver } from "../lib/notifications/resend";

const db = vi.hoisted(() => Object.assign(vi.fn(), { json: vi.fn(), begin: vi.fn() }));
vi.mock("postgres", () => ({ default: () => db }));
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

it("rejects absent configuration and untrusted callers before touching the queue", async () => {
  const request = new Request("http://localhost/api/notifications/retry", { method: "POST" });
  vi.stubEnv("NOTIFICATION_RETRY_SECRET", "");
  expect((await POST(request)).status).toBe(401);
  vi.stubEnv("NOTIFICATION_RETRY_SECRET", "fixture-only");
  expect((await POST(request)).status).toBe(401);
  expect(db).not.toHaveBeenCalled();
});

it("dispatches one owned immutable request through the actual POST handler and fake fetch", async () => {
  vi.stubEnv("NOTIFICATION_RETRY_SECRET", "fixture-only");
  vi.stubEnv("NOTIFICATION_FROM", "fixture@example.invalid");
  vi.stubEnv("DELIVERY_DATABASE_URL", "postgres://localhost/fixture");
  vi.stubEnv("RESEND_API_KEY", "fixture-only");
  const send = vi.fn().mockResolvedValue(Response.json({ id: "fixture" }));
  vi.stubGlobal("fetch", send);
  db.begin.mockImplementation(run => run(db));
  db.mockResolvedValueOnce([{ ownership: "owner", body: "stored bytes", delivery_key: "intent", remaining_ms: 30000 }])
    .mockResolvedValueOnce([{ allowed: true }]).mockResolvedValueOnce([]);
  const request = new Request("http://localhost/api/notifications/retry", {
    method: "POST", headers: { Authorization: "Bearer fixture-only" },
  });
  expect((await POST(request)).status).toBe(204);
  expect(send.mock.calls[0][1]).toMatchObject({ body: "stored bytes", headers: { "Idempotency-Key": "intent" } });
  expect(db.mock.calls[2].slice(1)).toEqual(["owner", "sent", 0]);
  db.mockRejectedValueOnce(new Error("fixture@example.invalid"));
  const error = await POST(request);
  expect(error.status).toBe(503);
  expect(await error.text()).toBe("");
});

it.each([[429,"retry"],[503,"retry"],[422,"failed"]] as const)("classifies HTTP %s", async (status, outcome) => {
  const send = vi.fn().mockResolvedValue(new Response(null, {status, headers: {"retry-after":"90"}}));
  expect(await deliver("intent","snapshot","fixture",send)).toEqual({outcome, delay: outcome === "retry" ? 90 : 0});
});

it("treats loss of the provider response as ambiguous", async () => {
  expect(await deliver("intent","snapshot","fixture",vi.fn().mockRejectedValue(new Error("fixture"))))
    .toEqual({outcome:"retry",delay:0});
});

it("keeps provider diagnostics and credentials out of application logs", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    const send = vi.fn().mockRejectedValue(new Error("fixture@example.invalid / synthetic-credential"));
    await deliver("intent", "snapshot", "synthetic-credential", send);
    expect(error).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  } finally {
    error.mockRestore();
    warn.mockRestore();
  }
});
