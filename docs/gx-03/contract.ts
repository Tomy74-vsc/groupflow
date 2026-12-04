// Cible GX-03. Aucune route ne consomme ce contrat.
import { z } from "zod";
import { inquirySchema } from "../../lib/inquiry/validation";

const choiceId = z.string().trim().min(1).max(120);
export const projectSchema = z.strictObject({
  organizer: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("private") }),
    z.strictObject({ kind: z.literal("business"), company: z.string().trim().min(1).max(120).optional() }),
  ]),
  schedule: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("fixed"), date: inquirySchema.shape.date }),
    z.strictObject({ kind: z.literal("flexible") }),
  ]),
  guests: inquirySchema.shape.guests,
  email: z.string().trim().pipe(inquirySchema.shape.email),
  consent: inquirySchema.shape.consent,
  consentVersion: choiceId,
  roomId: choiceId.optional(),
  offerId: choiceId.optional(),
});

export type Project = z.infer<typeof projectSchema>;
export const submissionSchema = z.strictObject({ key: inquirySchema.shape.key, project: projectSchema });
export type Submission = z.infer<typeof submissionSchema>;
export type AdmissionResult =
  | { kind: "received"; receiptRef: string }
  | { kind: "invalid" | "conflict" | "unavailable" | "rate_limited" | "verification_required" };

// Sur la sortie du schéma strict, ordonner tous les champs, y compris imbriqués.
// Référence de comparaison privée, jamais une clé publique ni une donnée analytique.
export function canonicalProject(project: Project): string {
  return JSON.stringify(projectSchema.parse(project), (_key, value: unknown) => {
    if (value === null || typeof value !== "object" || Array.isArray(value)) return value;
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
  });
}
