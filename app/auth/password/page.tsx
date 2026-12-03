import { setPassword } from "../actions";

export default async function PasswordPage({ searchParams }: {
  searchParams: Promise<{ status?: string }>;
}) {
  return <main><h1>Set password</h1>
    {(await searchParams).status === "failed" && <p role="alert">Password update failed.</p>}
    <form action={setPassword}>
      <label>New password <input name="password" type="password" autoComplete="new-password" required /></label>
      <button>Save password</button>
    </form>
  </main>;
}
