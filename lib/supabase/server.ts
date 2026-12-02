import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseConfig } from "./config";

// For route handlers and server actions that can persist session cookies.
export async function createClient() {
  const { url, key } = getSupabaseConfig();
  const store = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (updates) => {
        for (const { name, value, options } of updates) {
          store.set(name, value, options);
        }
      },
    },
  });
}
