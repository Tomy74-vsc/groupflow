import Link from "next/link";
import { invite, recover, signIn, signOut } from "./actions";

export default async function AuthPage({ searchParams }: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  return <main>
    <h1>GroupFlow account</h1>
    {status === "failed" && <p role="alert">The request could not be completed.</p>}
    {status === "requested" && <p>If your account is eligible, check your email for a recovery link.</p>}
    {status === "invited" && <p>Invitation sent.</p>}
    <form action={signIn}>
      <h2>Sign in</h2>
      <label>Email <input name="email" type="email" autoComplete="username" required /></label>
      <label>Password <input name="password" type="password" autoComplete="current-password" required /></label>
      <button>Sign in</button>
    </form>
    <form action={recover}>
      <h2>Recover your account</h2>
      <label>Account email <input name="email" type="email" required /></label>
      <button>Send recovery link</button>
    </form>
    <form action={invite}>
      <h2>Operator invitation</h2>
      <label>Tenant ID <input name="tenant" required /></label>
      <label>Invitee email <input name="email" type="email" required /></label>
      <button>Invite member</button>
    </form>
    <Link href="/auth/tenants" prefetch={false}>My tenant memberships</Link>
    <form action={signOut}><button>Sign out</button></form>
  </main>;
}
