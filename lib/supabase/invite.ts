import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "./config";
import { tenantAccess } from "./tenant-auth";

export async function inviteMember(tenantId: string, email: string) {
  const access = await tenantAccess(tenantId, true);
  if (!access.ok) return access.status;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("Missing server invitation configuration");
  const admin = createClient(getSupabaseConfig().url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data: ticket, error } = await admin.rpc("prepare_invite", {
    target: tenantId, actor: access.userId, recipient: email,
  });
  if (error || !ticket) return 403;
  const result = await admin.auth.admin.inviteUserByEmail(email, {
    data: { groupflow_ticket: ticket },
  });
  return result.error ? 400 : 200;
}
