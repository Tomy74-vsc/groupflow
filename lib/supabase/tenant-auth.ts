import "server-only";
import { createClient } from "./server";

export async function tenantAccess(tenantId: string, operatorOnly = false) {
  return tenantAccessWithClient(await createClient(), tenantId, operatorOnly);
}

export async function tenantAccessWithClient(client: Awaited<ReturnType<typeof createClient>>, tenantId: string, operatorOnly = false) {
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) return { ok: false, status: 401 } as const;

  const { data: membership } = await client.from("memberships")
    .select("role").eq("tenant_id", tenantId).eq("user_id", user.id).maybeSingle();
  if (!membership || (operatorOnly && membership.role !== "operator")) {
    return { ok: false, status: 403 } as const;
  }
  return { ok: true, userId: user.id, role: membership.role } as const;
}
