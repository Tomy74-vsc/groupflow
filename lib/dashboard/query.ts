import { z } from "zod";

export const statuses = ["new", "in_progress", "closed"] as const;
export const labels = { new: "New", in_progress: "In progress", closed: "Closed" };
export const pageSize = 10;
const id = z.uuid();
export const scope = z.strictObject({ tenant: id, inquiry: id.optional(), status: z.enum(statuses).optional(),
  page: z.string().regex(/^[1-9]\d{0,2}$/).default("1").transform(Number) });
export function parseQuery(params: URLSearchParams) {
  if (new Set(params.keys()).size !== params.size) return null;
  const result = scope.safeParse(Object.fromEntries(params));
  return result.success ? result.data : null;
}
export const change = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("status"), tenant: id, inquiry: id, previous: z.enum(statuses), value: z.enum(statuses) }),
  z.strictObject({ kind: z.literal("note"), tenant: id, inquiry: id, value: z.string().trim().min(1).max(500) }),
]);
export type Status = typeof statuses[number];
export type Inquiry = { id: string; party_size: number; requested_date: string | null; status: Status };
export type Result = { tenants: { id: string; name: string }[] } |
  { rows: Inquiry[]; more: boolean; name: string } |
  { detail: Inquiry & { contact_email: string }; notes: {id: string; body: string}[]; name: string };
