import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import styles from "../dashboard.module.css";

async function login(form: FormData) {
  "use server";
  const client = await createClient();
  const { error } = await client.auth.signInWithPassword({ email: String(form.get("email")).trim(), password: String(form.get("password")) });
  redirect(error ? "/dashboard/login?failed=1" : "/dashboard");
}
export default async function Login({ searchParams }: { searchParams: Promise<{failed?: string}> }) {
  return <main className={styles.dashboard}><h1>Restaurant sign in</h1>
    {(await searchParams).failed && <p role="alert">Sign-in failed.</p>}
    <form action={login}><label>Email<input required name="email" type="email" autoComplete="username"/></label>
      <label>Password<input required name="password" type="password" autoComplete="current-password"/></label><button>Sign in</button></form></main>;
}
