import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import cedar from "../fixtures/onboarding/cedar-room.json";
import { establishmentSchema, publicProjection } from "../lib/onboarding/config";
import { canonicalOrigin, installationLink, readPublication } from "../lib/inquiry/publication";
import { resolveGroupPage, submit } from "../lib/inquiry/server";

it("exports only the approved public projection and refuses malformed, reserved and mismatched files", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gf-public-"));
  vi.stubEnv("GF_PUBLICATION_DIR", dir);
  try {
    const snapshot = publicProjection(establishmentSchema.parse(cedar), crypto.randomUUID());
    expect(Object.keys(snapshot).sort()).toEqual(["description", "groupSettings", "name", "palette", "revision", "slug"]);
    await writeFile(join(dir, cedar.slug + ".json"), JSON.stringify(snapshot));
    expect(await readPublication(cedar.slug)).toEqual(snapshot);
    for (const slug of ["missing", "bad/name", "plum-parlour", "sleeping-orchard", ""]) {
      expect(await readPublication(slug)).toBeUndefined();
    }
    for (const entry of [{ ...snapshot, id: cedar.id }, { ...snapshot, slug: "unrelated" }, { ...snapshot, revision: "" }]) {
      await writeFile(join(dir, cedar.slug + ".json"), JSON.stringify(entry));
      expect(await readPublication(cedar.slug)).toBeUndefined();
    }
  } finally { vi.unstubAllEnvs(); await rm(dir, { recursive: true, force: true }); }
});

it("requires a configured HTTPS origin matching the verification host", () => {
  expect(canonicalOrigin("https://fixture.invalid:8443/", "fixture.invalid")).toBe("https://fixture.invalid:8443");
  for (const value of [undefined, "http://fixture.invalid", "https://other.invalid", "https://name@fixture.invalid", "https://fixture.invalid/?q=1", "https://fixture.invalid/#fragment", "https://fixture.invalid/other"])
    expect(canonicalOrigin(value, "fixture.invalid")).toBeUndefined();
  const result = installationLink("https://fixture.invalid", cedar.slug);
  expect(result.html).toBe('<a href="https://fixture.invalid/r/cedar-room">Réserver pour un groupe</a>');
  expect(installationLink("https://a&b.invalid", cedar.slug).html).toContain("a&amp;b.invalid");
});

it("keeps demo routes and excludes drafts from both reads and admissions", async () => {
  vi.stubEnv("GF_PUBLICATION_DIR", undefined);
  try {
    expect((await resolveGroupPage("plum-parlour")).page?.status).toBe("active");
    expect((await resolveGroupPage("sleeping-orchard")).page?.status).toBe("inactive");
    for (const slug of [cedar.slug, "sleeping-orchard", "bad/name"]) {
      expect((await resolveGroupPage(slug)).installation).toBeUndefined();
      expect(await submit(slug, {})).toBe(404);
    }
  } finally { vi.unstubAllEnvs(); }
});
