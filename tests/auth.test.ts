import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getUser: vi.fn(), signInWithPassword: vi.fn(), signOut: vi.fn(),
  verifyOtp: vi.fn(), updateUser: vi.fn(), resetPasswordForEmail: vi.fn(),
  maybeSingle: vi.fn(), from: vi.fn(), rpc: vi.fn(), inviteUserByEmail: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("../lib/supabase/server", () => ({
  createClient: async () => ({ auth: api, from: api.from }),
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ rpc: api.rpc, auth: { admin: api } }),
}));
vi.mock("next/navigation", () => ({ redirect: (path: string) => { throw Error(path); } }));
import { tenantAccess } from "../lib/supabase/tenant-auth";
import { inviteMember } from "../lib/supabase/invite";
import { confirm, recover, setPassword, signIn, signOut } from "../app/auth/actions";

function form(fields: Record<string,string>) {
  const data = new FormData();
  for (const [key,value] of Object.entries(fields)) data.set(key,value);
  return data;
}

describe("tenant session boundaries", () => {
  const query = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), maybeSingle: api.maybeSingle };
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://localhost:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "fixture");
    vi.stubEnv("SUPABASE_SECRET_KEY", "fixture");
    api.getUser.mockResolvedValue({data:{user:{id:"synthetic-user"}}});
    api.from.mockReturnValue(query);
  });
  it("denies missing or invalid sessions before a tenant lookup", async () => {
    api.getUser.mockResolvedValue({data:{user:null},error:{}});
    expect(await tenantAccess("north")).toEqual({ok:false,status:401});
    expect(api.from).not.toHaveBeenCalled();
  });
  it("binds membership to both the requested tenant and verified user", async () => {
    api.maybeSingle.mockResolvedValue({data:null});
    expect(await tenantAccess("south")).toEqual({ok:false,status:403});
    expect(query.eq.mock.calls).toEqual([["tenant_id","south"],["user_id","synthetic-user"]]);
  });
  it("permits a member read but denies the invite before privileged calls", async () => {
    api.maybeSingle.mockResolvedValue({data:{role:"member"}});
    expect((await tenantAccess("north")).ok).toBe(true);
    expect(await inviteMember("north","fixture@example.invalid")).toBe(403);
    expect(api.rpc).not.toHaveBeenCalled();
    expect(api.inviteUserByEmail).not.toHaveBeenCalled();
  });
  it("binds an operator invitation to the database reservation", async () => {
    api.maybeSingle.mockResolvedValue({data:{role:"operator"}});
    api.rpc.mockResolvedValue({data:"synthetic-ticket"});
    api.inviteUserByEmail.mockResolvedValue({error:null});
    expect(await inviteMember("north","fixture@example.invalid")).toBe(200);
    expect(api.rpc).toHaveBeenCalledWith("prepare_invite",{actor:"synthetic-user",target:"north",recipient:"fixture@example.invalid"});
    expect(api.inviteUserByEmail).toHaveBeenCalledWith("fixture@example.invalid",{data:{groupflow_ticket:"synthetic-ticket"}});
  });
  it.each(["invite","recovery"])("verifies %s and selects a fixed destination", async type => {
    api.verifyOtp.mockResolvedValue({error:null});
    await expect(confirm(form({type,token_hash:"synthetic",next:"/elsewhere"}))).rejects.toThrow("/auth/password");
    expect(api.verifyOtp).toHaveBeenCalledWith({type,token_hash:"synthetic"});
  });
  it("rejects an unexpected operation before verification", async () => {
    await expect(confirm(form({type:"signup",token_hash:"synthetic"}))).rejects.toThrow("/auth?status=failed");
    expect(api.verifyOtp).not.toHaveBeenCalled();
  });
  it("rejects expired links and sessions", async () => {
    api.verifyOtp.mockResolvedValue({error:{}});
    await expect(confirm(form({type:"invite",token_hash:"expired"}))).rejects.toThrow("/auth?status=failed");
    api.getUser.mockResolvedValue({data:{user:null},error:{}});
    await expect(setPassword(form({password:"fixture-password"}))).rejects.toThrow("/auth?status=failed");
    expect(api.updateUser).not.toHaveBeenCalled();
  });
  it("handles sign-in, recovery request, password update and local sign-out", async () => {
    for (const fn of [api.signInWithPassword,api.resetPasswordForEmail,api.updateUser,api.signOut]) fn.mockResolvedValue({error:null});
    const credentials = {email:"fixture@example.invalid",password:"fixture-password"};
    await expect(signIn(form(credentials))).rejects.toThrow("/auth/tenants");
    expect(api.signInWithPassword).toHaveBeenCalledWith(credentials);
    await expect(recover(form(credentials))).rejects.toThrow("/auth?status=requested");
    await expect(setPassword(form(credentials))).rejects.toThrow("/auth/tenants");
    await expect(signOut()).rejects.toThrow("/auth");
    expect(api.signOut).toHaveBeenCalledWith({scope:"local"});
  });
});
