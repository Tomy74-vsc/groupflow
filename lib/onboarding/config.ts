import { z } from "zod";
import { getPublicGroupPage } from "../../app/r/[slug]/public-settings.ts";

const label = (max: number) => z.string().trim().min(1).max(max);
export const profileSchema = z.strictObject({
  description: label(360),
  monogram: z.string().regex(/^[A-Z]{1,3}$/),
  image: z.enum(["table", "none"]),
  palette: z.enum(["juniper", "mulberry", "marine"]),
  typography: z.enum(["serif", "sans"]),
  groupSettings: z.strictObject({
    minGuests: z.int().min(1).max(1000),
    maxGuests: z.int().min(1).max(1000),
    minimumNoticeDays: z.int().min(0).max(365),
    diningStyle: label(80),
  }).refine(value => value.minGuests <= value.maxGuests, "Invalid guest range"),
});
export const publicationSlug = z.string().max(80).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).refine(slug => !getPublicGroupPage(slug), "Reserved public slug");

// Optional owner-published context, bound to the existing publication revision.
const reference = label(120);
export const eventContextSchema = z.strictObject({
  timeZone: z.string().max(100).optional(),
  consentVersion: reference,
  rooms: z.array(z.strictObject({ id: reference, seated: z.int().nonnegative(), standing: z.int().nonnegative() }))
    .refine(items => new Set(items.map(item => item.id)).size === items.length),
  offers: z.array(z.strictObject({ id: reference, capacity: z.enum(["seated", "standing"]) }))
    .refine(items => new Set(items.map(item => item.id)).size === items.length),
});

export const establishmentSchema = z.strictObject({
  id: z.uuid(),
  slug: publicationSlug,
  name: label(80),
  active: z.boolean(),
  profile: profileSchema,
  eventContext: eventContextSchema.optional(),
});

export const publicationSchema = z.strictObject({
  revision: z.uuid(),
  eventContext: eventContextSchema.optional(),
  slug: publicationSlug,
  name: establishmentSchema.shape.name,
  palette: profileSchema.shape.palette,
  description: profileSchema.shape.description,
  groupSettings: profileSchema.shape.groupSettings,
});

export function publicProjection(venue: z.infer<typeof establishmentSchema>, revision: string) {
  const { description, palette, groupSettings } = venue.profile;
  return publicationSchema.parse({ revision, slug: venue.slug, name: venue.name, description, palette, groupSettings,
    ...(venue.eventContext ? { eventContext: venue.eventContext } : {}) });
}
