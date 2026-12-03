import { expect, it, vi } from "vitest";
import { inquirySchema, qualifies } from "../lib/inquiry/validation";
import { verify } from "../lib/inquiry/server";

const fields = { email: "guest@example.invalid", guests: 8, date: "2030-01-06", consent: true,
  website: "", key: "00000000-0000-4000-8000-000000000001", token: "synthetic-proof" };
it("accepts valid fields and rejects unknown, malformed or spam input", () => {
  expect(inquirySchema.safeParse(fields).success).toBe(true);
  for (const change of [{ tenant_id: "other" }, { qualified: true }, { website: "filled" }, { consent: false },
    { email: "invalid" }, { date: "2030-02-30" }, { guests: 0 }, { token: "" }, { token: "x".repeat(2049) }])
    expect(inquirySchema.safeParse({ ...fields, ...change }).success).toBe(false);
});
it("uses inclusive party and UTC notice boundaries", () => {
  const settings = { minGuests: 8, maxGuests: 24, minimumNoticeDays: 5 };
  for (const [size, date, expected] of [[8,"2030-01-06",true],[24,"2030-01-06",true],
    [25,"2030-01-06",false],[7,"2030-01-06",false],[8,"2030-01-05",false]] as const)
    expect(qualifies(size, date, "2030-01-01", settings)).toBe(expected);
});
it("requires successful verification for the configured hostname and action", async () => {
  const valid = { success: true, action: "group_inquiry", hostname: "fixture.invalid" };
  for (const change of [{}, { hostname: "other.invalid" }, { action: "other" }, { success: false }]) {
    const send = vi.fn(async () => Response.json({ ...valid, ...change }));
    expect(await verify(fields.token, { secret: "fixture", hostname: valid.hostname }, send))
      .toBe(Object.keys(change).length === 0);
    expect(send).toHaveBeenCalledOnce();
  }
});
