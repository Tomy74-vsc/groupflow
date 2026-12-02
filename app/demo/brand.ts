import type { Branding } from "../r/[slug]/public-settings";

type BrandTokens = {
  surface: string;
  content: string;
  accent: string;
  typography: string;
  art: string;
  image?: {
    src: `/demo-assets/${string}`;
    alt: string;
    crop: "center" | "top" | "bottom";
  };
};

// Only reviewed local assets with descriptive alt text may replace the artwork.
const approvedImages = new Set<string>();
export function approvedImage(image: BrandTokens["image"]) {
  return image && approvedImages.has(image.src) && image.alt.trim() ? image : undefined;
}

const garden: BrandTokens = {
  surface: "bg-[#edf0df]", content: "text-[#213e30]", accent: "bg-[#284b36] text-white",
  typography: "font-serif tracking-tight", art: "garden",
};
const parlour: BrandTokens = {
  surface: "bg-[#f4e7ed]", content: "text-[#53253f]", accent: "bg-[#692e4f] text-white",
  typography: "font-serif italic tracking-tight", art: "parlour",
};

// Runtime inputs select a reviewed preset. Unrecognized values use the garden palette.
export function demoBrand(palette: Branding["palette"]): BrandTokens {
  return palette === "mulberry" ? parlour : garden;
}
