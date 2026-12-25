import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Account, call, day, invoiceBody, prisma, register, startApp, stopApp } from "./helpers";

const PASSWORD = "correct horse battery"; // what register() signs up with
let admin: Account, solo: Account;
beforeAll(async () => { await startApp(); admin = await register("Ada Admin", "Acme Studio"); solo = await register("Solo Sam"); });
afterAll(stopApp);

const join = (inviteCode: string, email: string) =>
  call("POST", "/auth/register/join-org", { body: { name: "Mia Member", email, password: PASSWORD, inviteCode } });
const login = (email: string, password: string) => call("POST", "/auth/login", { body: { email, password } });
const refresh = (cookie: string) => call("POST", "/auth/refresh", { headers: { cookie } });

describe("account settings", () => {
  it("renames a user; an individual's organization follows, a company's doesn't", async () => {
    const s = await call("PATCH", "/account/profile", { token: solo.token, body: { name: "  Samuel  " } });
    expect(s.body.data).toMatchObject({ user: { name: "Samuel" }, organization: { name: "Samuel" }, inviteCode: null });
    const a = await call("PATCH", "/account/profile", { token: admin.token, body: { name: "Ada" } });
    expect(a.body.data).toMatchObject({ user: { name: "Ada" }, organization: { name: "Acme Studio" } });
    expect((await call("PATCH", "/account/profile", { token: solo.token, body: { name: " " } })).status).toBe(422);
    expect(JSON.stringify(a.body)).not.toMatch(/password/i);
  });

  it("only admins see the invite code, replace it or rename the organization", async () => {
    const code = (await call("GET", "/account", { token: admin.token })).body.data.inviteCode;
    const member = await join(code, `mia-${Date.now()}@example.com`);
    expect(member.status).toBe(201);
    const token = member.body.data.accessToken;
    expect((await call("GET", "/account", { token })).body.data.inviteCode).toBeNull();
    for (const t of [token, solo.token]) {
      expect((await call("PATCH", "/account/organization", { token: t, body: { name: "Mine" } })).status).toBe(403);
      expect((await call("POST", "/account/organization/invite-code", { token: t })).status).toBe(403);
    }
    const next = (await call("POST", "/account/organization/invite-code", { token: admin.token })).body.data.inviteCode;
    expect(next).not.toBe(code);
    expect((await join(code, "late@example.com")).status).toBe(400);
    const renamed = await call("PATCH", "/account/organization", { token: admin.token, body: { name: "Acme Ltd" } });
    expect(renamed.body.data.organization.name).toBe("Acme Ltd");
  });

  it("changing the password needs the current one and keeps only this device signed in", async () => {
    const u = await register("Pat");
    const other = (await login(u.email, PASSWORD)).headers.get("set-cookie")!.split(";")[0];
    const change = (currentPassword: string, newPassword: string) =>
      call("POST", "/account/password", { token: u.token, headers: { cookie: u.cookie }, body: { currentPassword, newPassword } });
    expect((await change("wrong", "a brand new one")).status).toBe(400);
    expect((await change(PASSWORD, "short")).status).toBe(422);
    expect((await change(PASSWORD, "a brand new one")).status).toBe(200);
    expect((await refresh(other)).status).toBe(401);
    expect((await refresh(u.cookie)).status).toBe(200);
    expect((await login(u.email, PASSWORD)).status).toBe(401);
    expect((await login(u.email, "a brand new one")).status).toBe(200);
  });

  it("signs out other devices only", async () => {
    const u = await register("Dee");
    const other = (await login(u.email, PASSWORD)).headers.get("set-cookie")!.split(";")[0];
    const r = await call("POST", "/account/sessions/sign-out-others", { token: u.token, headers: { cookie: u.cookie } });
    expect(r.body.data.signedOut).toBe(1);
    expect((await refresh(other)).status).toBe(401);
    expect((await refresh(u.cookie)).status).toBe(200);
  });

  it("needs a signed-in user", async () => {
    expect((await call("GET", "/account")).status).toBe(401);
    expect((await call("GET", "/search?q=acme")).status).toBe(401);
  });
});

describe("search", () => {
  const search = async (q: string, acc = admin) => call("GET", `/search?q=${encodeURIComponent(q)}`, { token: acc.token });

  it("finds invoices and clients, ignoring case, inside one organization only", async () => {
    const inv = (await call("POST", "/billing/invoices", { token: admin.token, body: invoiceBody({
      invoiceNumber: "ZED-77", to: { name: "Globex", email: "pay@globex.test", company: "Globex Holdings" },
      brand: { logoUrl: "data:image/png;base64,AAAA" } }) })).body;
    for (const q of ["zed-7", "GLOBEX", "holdings", "pay@globex"]) {
      expect((await search(q)).body.invoices.map((i: any) => i.id), q).toEqual([inv.id]);
    }
    const hit = (await search("globex")).body;
    expect(hit.clients.map((c: any) => c.name)).toEqual(["Globex"]);
    expect(JSON.stringify(hit)).not.toContain("base64");
    expect((await search("globex", solo)).body).toEqual({ invoices: [], clients: [], hasMore: false });
  });

  it("shows a past-due invoice as overdue, like the invoice list does", async () => {
    const inv = (await call("POST", "/billing/invoices", { token: admin.token, body: invoiceBody({ invoiceNumber: "LATE-1" }) })).body;
    await (await prisma()).invoice.update({ where: { id: inv.id }, data: { status: "pending", dueDate: new Date(day(-3)) } });
    expect((await search("late-1")).body.invoices[0].status).toBe("overdue");
  });

  it("caps results and refuses very short searches", async () => {
    for (let i = 0; i < 7; i++) await call("POST", "/clients", { token: admin.token, body: { name: `Bulk ${i}` } });
    const r = (await search("bulk")).body;
    expect(r.clients).toHaveLength(6);
    expect(r.hasMore).toBe(true);
    expect((await search("b")).status).toBe(400);
  });
});
