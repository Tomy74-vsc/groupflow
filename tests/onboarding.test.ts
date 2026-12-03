import { describe, expect, it } from "vitest";
import { establishmentSchema } from "../lib/onboarding/config";
import cedar from "../fixtures/onboarding/cedar-room.json";
import kettle from "../fixtures/onboarding/blue-kettle.json";

describe("establishment configuration", () => {
  it.each([cedar, kettle])("accepts $slug", config => {
    expect(establishmentSchema.parse(config)).toEqual(config);
  });
  it.each([
    { slug: "Mixed-Case" }, { slug: "two--parts" }, { active: "false" },
    { notification_email: "fixture@example.invalid" },
    { profile: { ...cedar.profile, image: "https://example.invalid/image" } },
    { profile: { ...cedar.profile, typography: "url(custom)" } },
    { profile: { ...cedar.profile, groupSettings: { ...cedar.profile.groupSettings, minGuests: 100 } } },
  ])("rejects invalid or unknown configuration", change => {
    expect(establishmentSchema.safeParse({ ...cedar, ...change }).success).toBe(false);
  });
});
