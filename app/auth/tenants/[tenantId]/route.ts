import { tenantAccess } from "@/lib/supabase/tenant-auth";

export async function GET(_request: Request, context: RouteContext<"/auth/tenants/[tenantId]">) {
  const { tenantId } = await context.params;
  const access = await tenantAccess(tenantId);
  const headers = { "Cache-Control": "private, no-store" };
  if (!access.ok) return new Response(null, { status: access.status, headers });
  return Response.json({ tenantId, role: access.role }, { headers });
}
