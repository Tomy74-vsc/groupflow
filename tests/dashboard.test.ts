import { describe, expect, it } from "vitest";
import { change, parseQuery } from "../lib/dashboard/query";

const tenant = "00000000-0000-4000-8000-000000000001";
const inquiry = "00000000-0000-4000-8000-000000000002";
describe("inquiry dashboard inputs", () => {
  it.each(["page=0","page=1000","page=1&page=2","status=unknown","sort=body"])("rejects %s", suffix => {
    expect(parseQuery(new URLSearchParams(`tenant=${tenant}&${suffix}`))).toBeNull();
  });
  it("accepts the last bounded page and a supported filter", () => {
    expect(parseQuery(new URLSearchParams({tenant, page:"999", status:"closed"}))).toEqual({tenant,page:999,status:"closed"});
  });
  it.each(["   ", "a".repeat(501)])("rejects invalid note length", value => {
    expect(change.safeParse({kind:"note", tenant, inquiry, value}).success).toBe(false);
  });
  it("validates both sides of status changes", () => {
    expect(change.safeParse({kind:"status", tenant, inquiry, previous:"new", value:"in_progress"}).success).toBe(true);
    expect(change.safeParse({kind:"status", tenant, inquiry, previous:"new", value:"hidden"}).success).toBe(false);
  });
});
