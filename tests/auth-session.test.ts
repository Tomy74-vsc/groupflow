import { afterEach, expect, it, vi } from "vitest";
import { createClient } from "../lib/supabase/server";

const cookies = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => Array.from(cookies, ([name, value]) => ({ name, value })),
    set: (name: string, value: string) => {
      if (value) cookies.set(name, value);
      else cookies.delete(name);
    },
  }),
}));

afterEach(() => {
  cookies.clear();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("persists sign-in across SSR requests and removes the session on sign-out", async () => {
  const origin = "http://localhost:54321";
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", origin);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "synthetic");
  const user = { id: "10000000-0000-4000-8000-000000000001", aud: "authenticated" };
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const encode = (object: object) => Buffer.from(JSON.stringify(object)).toString("base64url");
  const token = [encode({ alg: "HS256" }), encode({ sub: user.id, exp: expires }), "fixture"].join(".");
  const transport = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    expect(url.origin).toBe(origin);
    switch (url.pathname) {
      case "/auth/v1/token":
        return Response.json({
          access_token: token, refresh_token: "synthetic-refresh", token_type: "bearer",
          expires_in: 3600, expires_at: expires, user,
        });
      case "/auth/v1/user":
        expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${token}`);
        return Response.json(user);
      case "/auth/v1/logout":
        return new Response(null, { status: 204 });
      default:
        throw Error("Unexpected local Auth request");
    }
  });
  vi.stubGlobal("fetch", transport);
  const first = await createClient();
  const signedIn = await first.auth.signInWithPassword({ email: "fixture@example.invalid", password: "fixture" });
  expect(signedIn.error).toBeNull();
  expect(cookies.size).toBeGreaterThan(0);
  const next = await createClient();
  expect((await next.auth.getUser()).data.user?.id).toBe(user.id);
  expect((await next.auth.signOut({ scope: "local" })).error).toBeNull();
  expect(cookies.size).toBe(0);
  const last = await createClient();
  expect((await last.auth.getUser()).data.user).toBeNull();
});
