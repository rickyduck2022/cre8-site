import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, renameSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import WebSocket from "ws";
import { createApiServer, createSeedState, normalizeCommunityData } from "../src/server.mjs";
import { accountDetails, createAccountEmailService } from "../src/accountEmail.mjs";
import { createTestAccountEmail } from "./helpers/accountMail.mjs";

async function fixture(t, options = {}) {
  const directory = mkdtempSync(join(tmpdir(), "cre8-account-"));
  const path = join(directory, "community.json");
  let now = Date.now();
  const mailbox = createTestAccountEmail();
  const logs = [];
  const server = createApiServer({
    dataPath: path, mediaDirectory: join(directory, "audio"), adminSeed: {}, pushService: null,
    accountEmail: mailbox, accountClock: () => now,
    logger: { error: (...args) => logs.push(args) }, ...options,
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    server.emit("shutdown");
    await new Promise((resolve) => server.close(resolve));
    rmSync(directory, { recursive: true, force: true });
  });
  async function call(route, body, cookie, method = body === undefined ? "GET" : "POST") {
    return fetch(base + route, {
      method, headers: { ...(cookie ? { cookie } : {}), ...(body === undefined ? {} : { "content-type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  }
  const token = (mail) => new URLSearchParams(mail.url.split("?")[1]).get("token");
  async function register(email, isArtist = false) {
    const response = await call("/api/register", { email, isArtist, displayName: "Community Member", password: "original-password" });
    assert.equal(response.status, 201, await response.text());
    return response.headers.get("set-cookie").split(";")[0];
  }
  async function verify(email) {
    const message = await mailbox.waitFor(email);
    const response = await call("/api/account/verify", { token: token(message) });
    assert.equal(response.status, 200);
    return token(message);
  }
  return { server, directory, path, base, mailbox, logs, call, token, register, verify,
    advance: (milliseconds) => { now += milliseconds; } };
}

for (const artistType of ["producer", "vocalist"]) test(`${artistType} registration persists its preference and public roles across restart`, async (t) => {
  const f = await fixture(t);
  const response = await f.call("/api/register", { displayName: "New Artist", password: "original-password", isArtist: true, artistType });
  assert.equal(response.status, 201);
  const { user } = await response.json();
  const cookie = response.headers.get("set-cookie").split(";")[0];
  const snapshot = await (await f.call("/api/community", undefined, cookie)).json();
  const role = artistType === "vocalist" ? "Vocalist" : "Producer";
  assert.equal(snapshot.account.artistType, artistType);
  assert.equal(snapshot.member.role, role);
  assert.equal(snapshot.artists[0].role, role);
  assert.equal(snapshot.account.canUpload, true);
  const publicMembers = await (await f.call("/api/members", undefined, cookie)).json();
  assert.ok(!JSON.stringify(publicMembers).includes('"artistType"'));
  f.server.emit("shutdown");
  await new Promise((resolve) => f.server.close(resolve));
  const restarted = await fixture(t, { dataPath: f.path });
  const login = await restarted.call("/api/login", { username: user.username, password: "original-password" });
  assert.equal(login.status, 200);
  const newCookie = login.headers.get("set-cookie").split(";")[0];
  const account = await (await restarted.call("/api/account", undefined, newCookie)).json();
  assert.equal(account.artistType, artistType);
});

test("artist type changes are validated, saved atomically with public roles, and do not grant capabilities by themselves", async (t) => {
  const f = await fixture(t);
  const cookie = await f.register(undefined);
  assert.equal((await f.call("/api/account", { artistType: "vocalist" }, cookie, "PATCH")).status, 400);
  assert.equal((await f.call("/api/profile", { role: "Vocalist", artistType: "vocalist" }, cookie, "PATCH")).status, 200);
  let account = await (await f.call("/api/account", undefined, cookie)).json();
  assert.equal(account.artistType, null);
  assert.equal(account.canUpload, false);
  assert.equal((await f.call("/api/account", { isArtist: true, artistType: "vocalist" }, cookie, "PATCH")).status, 200);
  assert.equal((await f.call("/api/account", { artistType: "producer" }, cookie, "PATCH")).status, 200);
  for (const artistType of ["other", 123, null]) {
    assert.equal((await f.call("/api/account", { artistType }, cookie, "PATCH")).status, 400);
  }
  const snapshot = await (await f.call("/api/community", undefined, cookie)).json();
  assert.equal(snapshot.account.artistType, "producer");
  assert.equal(snapshot.member.role, "Producer");
  assert.equal(snapshot.artists[0].role, "Producer");
  assert.equal((await f.call("/api/account", { isArtist: false }, cookie, "PATCH")).status, 200);
  account = await (await f.call("/api/account", undefined, cookie)).json();
  assert.equal(account.artistType, "producer");
  assert.equal(account.canUpload, false);
  assert.equal((await f.call("/api/account", { isArtist: true }, cookie, "PATCH")).status, 200);
  assert.equal((await (await f.call("/api/account", undefined, cookie)).json()).artistType, "producer");
});

test("legacy artist defaults preserve public roles and corrupt stored types fail explicitly", () => {
  const state = createSeedState();
  const user = state.users.find((user) => user.isArtist);
  const role = user.role;
  assert.equal(accountDetails(state, user).artistType, "producer");
  assert.equal(normalizeCommunityData(state).users.find((item) => item.id === user.id).role, role);
  user.artistType = "other";
  assert.throws(() => normalizeCommunityData(state), /Invalid stored artist type/);
});

test("failed artist type commits retain both preference and public roles", async (t) => {
  const f = await fixture(t);
  const cookie = await f.register(undefined, true);
  const backup = `${f.path}.backup`;
  renameSync(f.path, backup);
  mkdirSync(f.path);
  assert.equal((await f.call("/api/account", { artistType: "vocalist" }, cookie, "PATCH")).status, 503);
  rmSync(f.path, { recursive: true });
  renameSync(backup, f.path);
  const snapshot = await (await f.call("/api/community", undefined, cookie)).json();
  assert.equal(snapshot.account.artistType, "producer");
  assert.equal(snapshot.member.role, "Producer");
  assert.equal(snapshot.artists[0].role, "Producer");
});

test("registration rejects invalid artist types or type choices without artist access", async (t) => {
  const f = await fixture(t);
  for (const input of [{ isArtist: true, artistType: "other" }, { isArtist: false, artistType: "vocalist" }]) {
    assert.equal((await f.call("/api/register", { ...input, displayName: "Invalid", password: "original-password" })).status, 400);
  }
});

test("members register privately and opt into artists without verification gating release writes", async (t) => {
  const f = await fixture(t);
  const cookie = await f.register("Member@Example.test");
  const snapshot = await (await f.call("/api/community", undefined, cookie)).json();
  assert.equal(snapshot.account.email, "member@example.test");
  assert.equal(snapshot.account.isArtist, false);
  assert.equal(snapshot.account.canUpload, false);
  assert.deepEqual(snapshot.artists, []);
  assert.equal(snapshot.member.role, "Member");
  const publicView = await (await f.call("/api/members", undefined, cookie)).json();
  assert.ok(!JSON.stringify(publicView).includes("member@example.test"));
  assert.equal((await f.call("/api/account")).status, 401);
  const duplicate = await f.call("/api/register", { email: "MEMBER@example.test", displayName: "Other", password: "other-password" });
  assert.equal(duplicate.status, 429);
  f.advance(60001);
  assert.equal((await f.call("/api/register", { email: "MEMBER@example.test", displayName: "Other", password: "other-password" })).status, 409);
  const observer = await f.call("/api/login", { username: "meladee", password: "meladee" });
  const otherSnapshot = await (await f.call("/api/community", undefined, observer.headers.get("set-cookie").split(";")[0])).json();
  assert.ok(!JSON.stringify(otherSnapshot).includes("member@example.test"));
  for (const route of ["/api/packs", "/api/dubs", "/api/packs/missing/tracks", "/api/packs/missing/publish", "/api/uploads"]) {
    assert.equal((await f.call(route, {}, cookie)).status, 403, route);
  }
  assert.equal((await f.call("/api/uploads?type=avatar", {}, cookie)).status, 400);
  const avatar = await fetch(f.base + "/api/uploads?type=avatar", {
    method: "POST", headers: { cookie, "x-file-name": "avatar.png", "content-type": "image/png" }, body: Buffer.from("synthetic avatar"),
  });
  assert.equal(avatar.status, 201);
  const avatarUploadId = (await avatar.json()).uploadId;
  assert.equal((await f.call("/api/profile", { avatarUploadId }, cookie, "PATCH")).status, 200);
  const friends = await (await f.call("/api/buddies", { username: "meladee" }, cookie)).json();
  const buddy = friends.buddies.find((item) => item.username === "meladee");
  assert.equal((await f.call(`/api/conversations/${buddy.id}/messages`, { text: "Hello from a member" }, cookie)).status, 201);
  assert.equal((await f.call("/api/profile", { role: "DJ / Producer", isArtist: true, legacyUploadAccess: true }, cookie, "PATCH")).status, 200);
  assert.equal((await (await f.call("/api/account", undefined, cookie)).json()).canUpload, false);
  for (let index = 0; index < 2; index++) assert.equal((await f.call("/api/account", { isArtist: true }, cookie, "PATCH")).status, 200);
  let current = await (await f.call("/api/community", undefined, cookie)).json();
  assert.equal(current.artists.length, 1);
  assert.equal(current.account.canUpload, true);
  assert.equal(current.account.emailVerified, false);
  const artistId = current.artists[0].id;
  assert.equal((await f.call("/api/account", { isArtist: false }, cookie, "PATCH")).status, 200);
  assert.deepEqual((await (await f.call("/api/community", undefined, cookie)).json()).artists, []);
  assert.equal((await f.call("/api/account", { isArtist: true }, cookie, "PATCH")).status, 200);
  assert.equal((await (await f.call("/api/community", undefined, cookie)).json()).artists[0].id, artistId);
  const pack = await f.call("/api/packs", { title: "Draft" }, cookie);
  assert.equal(pack.status, 201);
  const verification = await f.verify("member@example.test");
  assert.equal((await f.call("/api/account/verify", { token: verification })).status, 400);
  current = await (await f.call("/api/community", undefined, cookie)).json();
  assert.equal(current.account.canUpload, true);
  assert.equal((await f.call("/api/account", { isArtist: false }, cookie, "PATCH")).status, 409);
  const login = await f.call("/api/login", { username: "MEMBER@example.test", password: "original-password" });
  assert.equal(login.status, 200);
  const disk = readFileSync(f.path, "utf8");
  assert.ok(!disk.includes(verification));
  assert.ok(!JSON.stringify(current.member).includes("@example.test"));
});

test("email-free signup persists members and artists without mail configuration", async (t) => {
  const f = await fixture(t, { accountEmail: null });
  for (const [email, isArtist] of [[undefined, false], ["", true], ["   ", true]]) {
    const cookie = await f.register(email, isArtist);
    const current = await (await f.call("/api/community", undefined, cookie)).json();
    assert.equal(current.account.email, null);
    assert.equal(current.account.emailVerified, false);
    assert.equal(current.account.canUpload, isArtist);
    const stored = JSON.parse(readFileSync(f.path, "utf8"));
    const member = stored.users.find((user) => user.id === current.member.id);
    assert.ok(member);
    assert.equal(Object.hasOwn(member, "email"), false);
    assert.equal(stored.accountMail.length, 0);
    assert.equal((await f.call("/api/login", { username: current.member.username, password: "original-password" })).status, 200);
    assert.equal((await f.call("/api/packs", { title: "Email-free draft" }, cookie)).status, isArtist ? 201 : 403);
  }
  for (const email of ["invalid", null, 123, {}]) {
    assert.equal((await f.call("/api/register", { email, displayName: "Invalid", password: "original-password" })).status, 400);
  }
  assert.equal(f.mailbox.messages.length, 0);
});

test("email-free signup retains source rate limiting without a shared empty-address cooldown", async (t) => {
  const f = await fixture(t, { accountEmail: null });
  for (let index = 0; index < 20; index++) await f.register(undefined);
  assert.equal((await f.call("/api/register", { displayName: "Limited", password: "original-password" })).status, 429);
});

test("recovery is uniform, single-use, expires precisely and revokes every session and socket", async (t) => {
  const f = await fixture(t);
  const cookie = await f.register("reset@example.test", true);
  await f.verify("reset@example.test");
  const identity = await (await f.call("/api/community", undefined, cookie)).json();
  const pack = (await (await f.call("/api/packs", { title: "Keep my draft" }, cookie)).json()).pack;
  const login = await f.call("/api/login", { username: "reset@example.test", password: "original-password" });
  const otherCookie = login.headers.get("set-cookie").split(";")[0];
  const socket = new WebSocket(f.base.replace("http", "ws") + "/api/chat", { headers: { cookie, origin: f.base } });
  await new Promise((resolve, reject) => { socket.once("open", resolve); socket.once("error", reject); });
  t.after(() => socket.terminate());
  const unknown = await f.call("/api/forgot-password", { email: "unknown@example.test" });
  const known = await f.call("/api/forgot-password", { email: "reset@example.test" });
  assert.equal(known.status, 202);
  assert.deepEqual(await unknown.json(), await known.json());
  const reset = f.token(await f.mailbox.waitFor("reset@example.test", "reset"));
  assert.equal((await f.call("/api/account/verify", { token: reset })).status, 400);
  const closed = new Promise((resolve) => socket.once("close", resolve));
  const results = await Promise.all([
    f.call("/api/reset-password", { token: reset, password: "replacement-password" }),
    f.call("/api/reset-password", { token: reset, password: "replacement-password" }),
  ]);
  assert.deepEqual(results.map((item) => item.status).sort(), [200, 400]);
  await closed;
  for (const oldCookie of [cookie, otherCookie]) assert.equal((await f.call("/api/community", undefined, oldCookie)).status, 401);
  assert.equal((await f.call("/api/login", { username: "reset@example.test", password: "original-password" })).status, 401);
  const restored = await f.call("/api/login", { username: "reset@example.test", password: "replacement-password" });
  assert.equal(restored.status, 200);
  const newCookie = restored.headers.get("set-cookie").split(";")[0];
  const restoredIdentity = await (await f.call("/api/community", undefined, newCookie)).json();
  assert.equal(restoredIdentity.member.id, identity.member.id);
  assert.equal(restoredIdentity.artists[0].id, identity.artists[0].id);
  assert.equal((await f.call(`/api/packs/${pack.id}`, undefined, newCookie)).status, 200);
  const count = f.mailbox.messages.length;
  assert.equal((await f.call("/api/forgot-password", { email: "reset@example.test" })).status, 202);
  const expired = f.token(await f.mailbox.waitFor("reset@example.test", "reset", count));
  f.advance(30 * 60000);
  assert.equal((await f.call("/api/reset-password", { token: expired, password: "another-password" })).status, 400);
});

test("email changes retain old verified recovery until explicit pending-address verification", async (t) => {
  const f = await fixture(t);
  const cookie = await f.register("old@example.test", true);
  await f.verify("old@example.test");
  assert.equal((await f.call("/api/account", { email: "new@example.test", password: "wrong" }, cookie, "PATCH")).status, 403);
  assert.equal((await f.call("/api/account", { email: "new@example.test", password: "original-password" }, cookie, "PATCH")).status, 200);
  f.advance(60001);
  assert.equal((await f.call("/api/register", { email: "new@example.test", displayName: "Other", password: "original-password" })).status, 409);
  let details = await (await f.call("/api/account", undefined, cookie)).json();
  assert.equal(details.email, "old@example.test");
  assert.equal(details.pendingEmail, "new@example.test");
  await f.call("/api/forgot-password", { email: "old@example.test" });
  const oldReset = f.token(await f.mailbox.waitFor("old@example.test", "reset"));
  await f.verify("new@example.test");
  assert.equal((await f.call("/api/reset-password", { token: oldReset, password: "replacement-password" })).status, 400);
  details = await (await f.call("/api/account", undefined, cookie)).json();
  assert.equal(details.email, "new@example.test");
  assert.equal(details.pendingEmail, null);
  assert.equal((await f.call("/api/login", { username: "old@example.test", password: "original-password" })).status, 401);
  assert.equal((await f.call("/api/login", { username: "new@example.test", password: "original-password" })).status, 200);
});

test("unverified accounts get no reset mail, have resend cooldown and expired verification is unusable", async (t) => {
  const f = await fixture(t);
  await f.register("waiting@example.test");
  const first = f.token(await f.mailbox.waitFor("waiting@example.test"));
  await f.call("/api/forgot-password", { email: "waiting@example.test" });
  assert.equal(f.mailbox.messages.some((item) => item.purpose === "reset"), false);
  assert.equal((await f.call("/api/account/verification", { email: "waiting@example.test" })).status, 429);
  f.advance(60001);
  const count = f.mailbox.messages.length;
  assert.equal((await f.call("/api/account/verification", { email: "waiting@example.test" })).status, 202);
  const latest = f.token(await f.mailbox.waitFor("waiting@example.test", "verification", count));
  assert.equal((await f.call("/api/account/verify", { token: first })).status, 400);
  f.advance(24 * 60 * 60000);
  assert.equal((await f.call("/api/account/verify", { token: latest })).status, 400);
  for (let index = 0; index < 3; index++) assert.equal((await f.call("/api/forgot-password", { email: "missing@example.test" })).status, 202);
  assert.equal((await f.call("/api/forgot-password", { email: "MISSING@example.test" })).status, 429);
});

test("missing mail configuration is explicit and legacy logins/uploads survive migration", async (t) => {
  const f = await fixture(t, { accountEmail: null });
  for (const route of ["/api/register", "/api/forgot-password", "/api/account/verification"]) {
    assert.equal((await f.call(route, { email: "missing@example.test" })).status, 503);
  }
  const response = await f.call("/api/login", { username: "meladee", password: "meladee" });
  assert.equal(response.status, 200);
  const cookie = response.headers.get("set-cookie").split(";")[0];
  assert.equal((await (await f.call("/api/account", undefined, cookie)).json()).canUpload, true);
  const data = createSeedState();
  data.schemaVersion = 8; delete data.accountMail;
  for (const user of data.users) { delete user.isArtist; delete user.legacyUploadAccess; delete user.credentialVersion; }
  const previous = data.users[0].passwordHash;
  normalizeCommunityData(data);
  assert.equal(data.schemaVersion, 12);
  assert.equal(data.users[0].passwordHash, previous);
  assert.equal(data.users[0].legacyUploadAccess, true);
  assert.equal(data.users[0].email, undefined);
});

test("delivered reset challenges survive a JSON server restart without storing raw tokens", async (t) => {
  const f = await fixture(t);
  await f.register("restart@example.test");
  await f.verify("restart@example.test");
  await f.call("/api/forgot-password", { email: "restart@example.test" });
  const reset = f.token(await f.mailbox.waitFor("restart@example.test", "reset"));
  await new Promise((resolve) => f.server.close(resolve));
  const restarted = createApiServer({
    dataPath: f.path, mediaDirectory: join(f.directory, "audio"),
    accountEmail: createTestAccountEmail(), adminSeed: {}, pushService: null,
  });
  t.after(() => new Promise((resolve) => restarted.close(resolve)));
  await new Promise((resolve) => restarted.listen(0, "127.0.0.1", resolve));
  const response = await fetch(`http://127.0.0.1:${restarted.address().port}/api/reset-password`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: reset, password: "replacement-password" }),
  });
  assert.equal(response.status, 200);
  assert.ok(!readFileSync(f.path, "utf8").includes(reset));
});

test("failed JSON commits cannot consume a reset link or change credentials", async (t) => {
  const f = await fixture(t);
  await f.register("atomic@example.test");
  await f.verify("atomic@example.test");
  await f.call("/api/forgot-password", { email: "atomic@example.test" });
  const reset = f.token(await f.mailbox.waitFor("atomic@example.test", "reset"));
  const before = readFileSync(f.path, "utf8");
  const backup = `${f.path}.backup`;
  renameSync(f.path, backup);
  mkdirSync(f.path);
  const failed = await f.call("/api/reset-password", { token: reset, password: "replacement-password" });
  assert.equal(failed.status, 503);
  rmSync(f.path, { recursive: true });
  writeFileSync(f.path, before);
  const original = await f.call("/api/login", { username: "atomic@example.test", password: "original-password" });
  assert.equal(original.status, 200);
  assert.equal((await f.call("/api/reset-password", { token: reset, password: "replacement-password" })).status, 200);
});

test("mail retries resume after restart, supersede old challenges and stop after three failures", async (t) => {
  const failing = createTestAccountEmail();
  failing.send = async (message) => { failing.messages.push(message); throw new Error("provider body must not enter logs"); };
  const f = await fixture(t, { accountEmail: failing });
  await f.register("retry@example.test");
  const first = await failing.waitFor("retry@example.test");
  for (let attempt = 0; attempt < 100 && !f.logs.length; attempt++) await delay(10);
  assert.equal(f.logs.length, 1);
  await new Promise((resolve) => f.server.close(resolve));
  let latest = first;
  for (let attempt = 2; attempt <= 3; attempt++) {
    const stored = JSON.parse(readFileSync(f.path, "utf8"));
    const server = createApiServer({
      dataPath: f.path, mediaDirectory: join(f.directory, "audio"),
      accountEmail: failing, accountClock: () => stored.accountMail[0].nextAttemptAt + 1,
      adminSeed: {}, pushService: null, logger: { error: (...args) => f.logs.push(args) },
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    latest = await failing.waitFor("retry@example.test", "verification", attempt - 1);
    for (let wait = 0; wait < 100 && f.logs.length < attempt; wait++) await delay(10);
    await new Promise((resolve) => server.close(resolve));
  }
  assert.notEqual(f.token(first), f.token(latest));
  assert.match(f.logs.at(-1)[0], /permanently failed/);
  assert.ok(!JSON.stringify(f.logs).includes("provider body"));
  const disk = readFileSync(f.path, "utf8");
  assert.equal(JSON.parse(disk).accountMail[0].attempts, 3);
  assert.ok(!disk.includes(f.token(latest)));
  const healthy = createTestAccountEmail();
  const restarted = createApiServer({
    dataPath: f.path, mediaDirectory: join(f.directory, "audio"), accountEmail: healthy,
    accountClock: () => Date.now() + 86400000, adminSeed: {}, pushService: null,
  });
  await new Promise((resolve) => restarted.listen(0, "127.0.0.1", resolve));
  await delay(40);
  assert.equal(healthy.messages.length, 0);
  const response = await fetch(`http://127.0.0.1:${restarted.address().port}/api/account/verify`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: f.token(first) }),
  });
  assert.equal(response.status, 400);
  await new Promise((resolve) => restarted.close(resolve));
});

test("failed account creation never sends mail and source limits ignore spoofed forwarding", async (t) => {
  const f = await fixture(t);
  renameSync(f.path, `${f.path}.backup`);
  mkdirSync(f.path);
  assert.equal((await f.call("/api/register", { email: "rollback@example.test", displayName: "Rollback", password: "original-password" })).status, 503);
  await delay(30);
  assert.equal(f.mailbox.messages.length, 0);
  rmSync(f.path, { recursive: true });
  renameSync(`${f.path}.backup`, f.path);
  for (let index = 0; index < 19; index++) {
    const response = await fetch(f.base + "/api/forgot-password", {
      method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": `192.0.2.${index}` },
      body: JSON.stringify({ email: `unknown${index}@example.test` }),
    });
    assert.equal(response.status, 202);
  }
  assert.equal((await f.call("/api/forgot-password", { email: "another@example.test" })).status, 429);
});

test("Resend uses canonical configuration, explicit failures and never returns provider content", async () => {
  assert.equal(createAccountEmailService({}), null);
  assert.throws(() => createAccountEmailService({ RESEND_API_KEY: "synthetic", ACCOUNT_EMAIL_FROM: "test@example.test", PUBLIC_APP_URL: "http://example.test", NODE_ENV: "production" }), /HTTPS/);
  const calls = [];
  const service = createAccountEmailService({
    RESEND_API_KEY: "synthetic", ACCOUNT_EMAIL_FROM: "test@example.test", PUBLIC_APP_URL: "https://example.test",
  }, async (...args) => { calls.push(args); return { ok: false, status: 429 }; });
  await assert.rejects(service.send({ to: "member@example.test", purpose: "reset", url: "https://example.test/#/reset-password?token=synthetic" }), { code: "MAIL_HTTP_429" });
  assert.equal(calls[0][0], "https://api.resend.com/emails");
  assert.equal(JSON.parse(calls[0][1].body).to[0], "member@example.test");
});

test("account routes reject non-object inputs without internal errors", async (t) => {
  const f = await fixture(t);
  for (const route of ["/api/login", "/api/register", "/api/forgot-password", "/api/account/verification", "/api/account/verify", "/api/reset-password"]) {
    assert.equal((await f.call(route, null)).status, 400, route);
  }
});
