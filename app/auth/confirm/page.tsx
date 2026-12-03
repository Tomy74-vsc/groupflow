import type { Metadata } from "next";
import { confirm } from "../actions";

export const metadata: Metadata = { referrer: "strict-origin", robots: { index: false } };

export default async function ConfirmPage({ searchParams }: {
  searchParams: Promise<{ type?: string; token_hash?: string }>;
}) {
  const { type, token_hash } = await searchParams;
  if ((type !== "invite" && type !== "recovery") || !token_hash) {
    return <main><h1>Invalid account link</h1></main>;
  }
  return <main><h1>{type === "invite" ? "Accept invitation" : "Recover account"}</h1>
    <form action={confirm}>
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="token_hash" value={token_hash} />
      <button>Continue to set password</button>
    </form>
  </main>;
}
