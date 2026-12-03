import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { tenantAccessWithClient } from "@/lib/supabase/tenant-auth";
import { establishmentSchema } from "@/lib/onboarding/config";
import { EstablishmentPreview } from "./preview";

export const dynamic = "force-dynamic";

export default async function PreviewPage({ params }: PageProps<"/onboarding/[tenantId]">) {
  const { tenantId } = await params;
  const client = await createClient();
  const access = await tenantAccessWithClient(client, tenantId, true);
  if (!access.ok) notFound();
  const { data } = await client.from("tenants")
    .select("id,slug,name,active,profile,memberships!inner(user_id,role)")
    .eq("id", tenantId).eq("active", true)
    .eq("memberships.user_id", access.userId).eq("memberships.role", "operator").maybeSingle();
  if (!data) notFound();
  const venue = establishmentSchema.safeParse({
    id: data.id, name: data.name, slug: data.slug, active: data.active, profile: data.profile,
  });
  if (!venue.success) notFound();
  return <EstablishmentPreview venue={venue.data} />;
}
