export type Branding = {
  name: string;
  palette: "juniper" | "mulberry" | "marine";
};

export type PublicGroupPage =
  | { status: "inactive" }
  | {
      status: "active";
      branding: Branding;
      description: string;
      groupSettings: {
        minGuests: number;
        maxGuests: number;
        minimumNoticeDays: number;
        diningStyle: string;
      };
    };

// Only public presentation fields belong here. The future server-side adapter
// can return undefined for an unknown slug without exposing a tenant record.
const fixtures = new Map<string, PublicGroupPage>([
  ["moss-and-millet", {
    status: "active", branding: { name: "Moss & Millet", palette: "juniper" },
    description: "Gather around long oak tables for a seasonal supper of garden vegetables and wood-fired grains.",
    groupSettings: { minGuests: 8, maxGuests: 24, minimumNoticeDays: 5, diningStyle: "Family-style supper" },
  }],
  ["plum-parlour", {
    status: "active", branding: { name: "Plum Parlour", palette: "mulberry" },
    description: "Settle into a velvet booth for an afternoon of miniature pastries, preserves and fragrant teas.",
    groupSettings: { minGuests: 6, maxGuests: 16, minimumNoticeDays: 3, diningStyle: "Afternoon tea" },
  }],
  ["tidal-lantern", {
    status: "active", branding: { name: "Tidal Lantern", palette: "marine" },
    description: "Share a coastal tasting menu beneath lanterns in a bright dining room inspired by the sea.",
    groupSettings: { minGuests: 10, maxGuests: 40, minimumNoticeDays: 7, diningStyle: "Coastal tasting menu" },
  }],
  ["sleeping-orchard", { status: "inactive" }],
]);

export function getPublicGroupPage(slug: string) {
  return fixtures.get(slug);
}
