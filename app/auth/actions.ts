"use server";

import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";
import { inviteMember } from "../../lib/supabase/invite";

function field(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

export async function signIn(form: FormData) {
  const client = await createClient();
  const { error } = await client.auth.signInWithPassword({
    email: field(form, "email").trim(), password: field(form, "password"),
  });
  redirect(error ? "/auth?status=failed" : "/auth/tenants");
}

export async function signOut() {
  const client = await createClient();
  const { error } = await client.auth.signOut({ scope: "local" });
  redirect(error ? "/auth?status=failed" : "/auth");
}

export async function recover(form: FormData) {
  const client = await createClient();
  await client.auth.resetPasswordForEmail(field(form, "email").trim());
  redirect("/auth?status=requested");
}

export async function setPassword(form: FormData) {
  const client = await createClient();
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) redirect("/auth?status=failed");
  const result = await client.auth.updateUser({ password: field(form, "password") });
  redirect(result.error ? "/auth/password?status=failed" : "/auth/tenants");
}

export async function confirm(form: FormData) {
  const type = field(form, "type");
  const token = field(form, "token_hash");
  if ((type !== "invite" && type !== "recovery") || !token) redirect("/auth?status=failed");
  const client = await createClient();
  const { error } = await client.auth.verifyOtp({ token_hash: token, type });
  redirect(error ? "/auth?status=failed" : "/auth/password");
}

export async function invite(form: FormData) {
  const status = await inviteMember(field(form, "tenant"), field(form, "email").trim());
  redirect(status === 200 ? "/auth?status=invited" : "/auth?status=failed");
}
