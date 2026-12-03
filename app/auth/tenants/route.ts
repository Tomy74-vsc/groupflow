import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const client = await createClient();
  const { data: { user }, error } = await client.auth.getUser();
  const headers = { "Cache-Control": "private, no-store" };
  if (error || !user) return new Response(null, { status: 401, headers });
  const memberships = await client.from("memberships").select("tenant_id, role").eq("user_id", user.id);
  if (memberships.error) return new Response(null, { status: 503, headers });
  return Response.json(memberships.data, { headers });
}
