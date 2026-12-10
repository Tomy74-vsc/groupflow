import { expect, it } from "vitest";
import { establishmentSchema, publicProjection } from "../lib/onboarding/config";
import venue from "../fixtures/onboarding/cedar-room.json";
import { civilDay, evaluate } from "../lib/inquiry/qualification";
import { projectSchema, type Project } from "../lib/inquiry/project";

const settings = { minGuests: 8, maxGuests: 24, minimumNoticeDays: 5, diningStyle: "fixture" };
const context = { timeZone: "Europe/Paris", consentVersion: "v2", rooms: [{ id: "salon", seated: 8, standing: 12 }],
  offers: [{ id: "meal", capacity: "seated" as const }, { id: "buffet", capacity: "standing" as const }] };
const project: Project = { organizer: { kind: "private" }, guests: 8, email: "guest@example.invalid",
  schedule: { kind: "fixed", date: "2026-12-10" }, consent: true, consentVersion: "v2" };
const instant = new Date("2026-12-04T23:30:00Z");
it("calcule le jour du lieu aux deux minuits UTC et le préavis en jours civils", () => {
  expect(civilDay("Europe/Paris", instant)).toBe("2026-12-05");
  expect(civilDay("America/Los_Angeles", new Date("2026-12-05T00:30:00Z"))).toBe("2026-12-04");
  for (const zone of [undefined, "Mars/Base", "+02:00"]) expect(civilDay(zone, instant)).toBeUndefined();
  expect(evaluate({ ...project, schedule: { kind: "fixed", date: "2026-12-04" } }, settings, context, instant)).toBe("invalid");
  expect(evaluate({ ...project, schedule: { kind: "fixed", date: "2026-12-04" } }, { ...settings, minimumNoticeDays: 0 },
    { ...context, timeZone: "America/Los_Angeles" }, new Date("2026-12-05T00:30:00Z"))).toBe("qualified");
});
it("sépare contraintes techniques, qualification et préférences publiées", () => {
  const decide = (change: Partial<Project>) => evaluate({ ...project, ...change }, settings, context, instant);
  for (const guests of [1, 1000]) expect(projectSchema.safeParse({ ...project, guests }).success).toBe(true);
  for (const guests of [0, 1.5, 1001]) expect(projectSchema.safeParse({ ...project, guests }).success).toBe(false);
  for (const guests of [7, 8, 24, 25]) expect(decide({ guests })).toBe([8, 24].includes(guests) ? "qualified" : "review");
  expect(decide({ schedule: { kind: "fixed", date: "2026-12-09" } })).toBe("review");
  expect(decide({ schedule: { kind: "flexible" } })).toBe("review");
  expect(decide({ roomId: "salon", offerId: "meal" })).toBe("qualified");
  expect(decide({ guests: 10, roomId: "salon", offerId: "meal" })).toBe("review");
  expect(decide({ guests: 12, roomId: "salon", offerId: "buffet" })).toBe("qualified");
  expect(decide({ roomId: "salon" })).toBe("review");
  expect(decide({ roomId: "other-tenant" })).toBe("invalid");
  expect(decide({ offerId: "withdrawn" })).toBe("invalid");
  expect(evaluate(project, settings, undefined, instant)).toBe("unavailable");
});

it("lie les références validées à la publication de ce lieu", () => {
  const revision = "00000000-0000-4000-8000-000000000001";
  const config = establishmentSchema.parse({ ...venue, eventContext: context });
  expect(publicProjection(config, revision)).toMatchObject({ revision, slug: venue.slug, eventContext: context });
  expect(publicProjection(establishmentSchema.parse(venue), revision).eventContext).toBeUndefined();
});
