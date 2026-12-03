import { resolveGroupPage } from "@/lib/inquiry/server";

import { createClient } from "@/lib/supabase/server";
import { tenantAccessWithClient } from "@/lib/supabase/tenant-auth";
import { establishmentSchema } from "@/lib/onboarding/config";
const headers = { "Cache-Control": "private, no-store" };

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: RouteContext<"/onboarding/[tenantId]/view">) {
  const { tenantId } = await params;
  const client = await createClient();
  const access = await tenantAccessWithClient(client, tenantId, true);
  if (!access.ok) return new Response(null, { status: access.status, headers });
  const { data } = await client.from("tenants")
    .select("id,slug,name,active,establishment_presentations!inner(presentation),memberships!inner(user_id,role)")
    .eq("id", tenantId).eq("active", true)
    .eq("memberships.user_id", access.userId).eq("memberships.role", "operator").maybeSingle()
    .overrideTypes<{id:string; slug:string; name:string; active:boolean; establishment_presentations:{presentation:unknown}} | null, {merge:false}>();
  if (!data) return new Response(null, { status: 404, headers });
  const venue = establishmentSchema.safeParse({
    id: data.id, name: data.name, slug: data.slug, active: data.active, profile: data.establishment_presentations.presentation,
  });
  if (!venue.success) return new Response(null, { status: 404, headers });
  const { name, profile } = venue.data;
  return Response.json({
    installation: (await resolveGroupPage(venue.data.slug, tenantId)).installation ?? null,
    name, initials: profile.monogram, description: profile.description,
    palette: profile.palette, sans: profile.typography === "sans", tableImage: profile.image === "table",
    groups: profile.groupSettings,
  }, { headers });
}
