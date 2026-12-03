import { readFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { publicationSchema, publicationSlug } from "../onboarding/config";

export async function readPublication(slug: string) {
  const directory = process.env.GF_PUBLICATION_DIR;
  if (!directory || !isAbsolute(directory) || !publicationSlug.safeParse(slug).success) return;
  try {
    const value = publicationSchema.safeParse(JSON.parse(await readFile(join(directory, slug + ".json"), "utf8")));
    if (value.success && value.data.slug === slug) return value.data;
  } catch { /* Missing or unreadable snapshots are unavailable. */ }
}

export function canonicalOrigin(value: string | undefined, hostname: string) {
  if (!value) return;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && url.hostname === hostname && (value === url.origin || value === url.origin + "/"))
      return url.origin;
  } catch { /* Invalid configuration disables publication. */ }
}

export function installationLink(origin: string, slug: string) {
  const href = new URL("/r/" + encodeURIComponent(slug), origin).href;
  const escaped = href.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("'", "&#39;")
    .replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return { href, html: `<a href="${escaped}">Réserver pour un groupe</a>` };
}
