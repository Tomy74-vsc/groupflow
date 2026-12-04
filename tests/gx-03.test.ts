import { expect, it } from "vitest";
import { canonicalProject, projectSchema, type Project } from "../docs/gx-03/contract";

const project: Project = {
  organizer: { kind: "business", company: "Atelier Exemple" },
  schedule: { kind: "flexible" }, guests: 18, email: "atelier@example.com",
  consent: true, consentVersion: "v1", roomId: "salon", offerId: "diner",
};

it("conserve le même contenu canonique après normalisation et permutation des champs", () => {
  const reordered = { ...project, organizer: { company: " Atelier Exemple ", kind: "business" as const } };
  expect(canonicalProject(reordered)).toBe(canonicalProject(project));
});

it("distingue chaque préférence et la version des conditions", () => {
  const changes: Partial<Project>[] = [
    { organizer: { kind: "private" } }, { organizer: { kind: "business", company: "Autre" } },
    { schedule: { kind: "fixed", date: "2030-01-01" } }, { guests: 19 },
    { email: "autre@example.com" }, { consentVersion: "v2" },
    { roomId: undefined }, { roomId: "terrasse" }, { offerId: "buffet" },
  ];
  for (const change of changes) expect(canonicalProject({ ...project, ...change })).not.toBe(canonicalProject(project));
});

it("refuse les combinaisons ambiguës et réutilise les bornes de l’admission", () => {
  for (const change of [{ schedule: { kind: "flexible", date: "2030-01-01" } },
    { organizer: { kind: "private", company: "Exemple" } }, { consent: false }, { guests: 1001 },
    { schedule: { kind: "fixed", date: "2030-02-30" } }, { qualified: true }]) {
    expect(projectSchema.safeParse({ ...project, ...change }).success).toBe(false);
  }
});
