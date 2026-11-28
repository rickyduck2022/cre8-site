import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { test } from "node:test";
import WebSocket from "ws";
import { createApiServer, initializeData } from "../src/server.mjs";
import { createTestAccountEmail } from "./helpers/accountMail.mjs";

const testDirectory = dirname(fileURLToPath(import.meta.url));

async function fixture(t, { history = false } = {}) {
  const directory = mkdtempSync(join(testDirectory, ".community-rail-"));
  const dataPath = join(directory, "community.json");
  const mediaDirectory = join(directory, "audio");
  const data = initializeData(dataPath, mediaDirectory);
  let now = Date.now();
  if (history) {
    const dub = (id, distribution) => ({
      id, title: id, artistId: "artist-holik", uploaderId: "user-holik",
      uploadedAt: new Date(now).toISOString(), distribution, version: 1,
      audioSource: "upload", artwork: "whitelabel",
    });
    data.dubs.push(
      dub("dub-public", "worldwide"),
      dub("dub-private", "private"),
      dub("dub-pack-private", "private"),
      dub("dub-alist", "alist"),
    );
    data.packs.push({
      id: "pack-private", ownerId: "user-holik", status: "published",
      distribution: "private", dubIds: ["dub-pack-private"], grants: [{ userId: "user-holik" }],
    });
    const member = data.users.find((item) => item.id === "user-meladee");
    member.communityRailHistory = {
      revision: 4,
      entries: [
        { dubId: "dub-public", playedAt: new Date(now - 1000).toISOString() },
        { dubId: "dub-private", playedAt: new Date(now - 2000).toISOString() },
        { dubId: "dub-pack-private", packId: "pack-private", playedAt: new Date(now - 3000).toISOString() },
        { dubId: "dub-public", packId: "missing-pack", playedAt: new Date(now - 4000).toISOString() },
        { dubId: "dub-alist", playedAt: new Date(now - 5000).toISOString() },
      ],
    };
    writeFileSync(dataPath, `${JSON.stringify(data, null, 2)}\n`);
  }
  const mailbox = createTestAccountEmail();
  const server = createApiServer({
    dataPath, mediaDirectory, accountEmail: mailbox, accountClock: () => now,
    adminSeed: {}, pushService: null, logger: { error() {} },
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    server.emit("shutdown");
    await new Promise((resolve) => server.close(resolve));
    rmSync(directory, { recursive: true, force: true });
  });
  const call = (route, body, cookie, method = body === undefined ? "GET" : "POST") =>
    fetch(base + route, {
      method,
      headers: {
        ...(cookie ? { cookie } : {}),
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const login = async (username, password) => {
    const response = await call("/api/login", { username, password });
    assert.equal(response.status, 200);
    return response.headers.get("set-cookie").split(";")[0];
  };
  return {
    base, call, dataPath, mailbox, login,
    advance(milliseconds) { now += milliseconds; },
  };
}

function verificationToken(message) {
  return new URLSearchParams(message.url.split("?")[1]).get("token");
}

test("signup invites are digest-backed, revocable, expiring, and credited once at first verification", async (t) => {
  const f = await fixture(t);
  const inviterCookie = await f.login("meladee", "meladee");
  const issued = await f.call("/api/community-rail/invite", {}, inviterCookie);
  assert.equal(issued.status, 201);
  const invite = await issued.json();
  assert.ok(Math.abs(Date.parse(invite.expiresAt) - (Date.now() + 7 * 86400000)) < 1000);
  assert.equal(invite.verifiedSignups, 0);
  assert.match(invite.token, /^[a-f0-9]{64}$/);

  const disk = readFileSync(f.dataPath, "utf8");
  assert.ok(!disk.includes(invite.token));
  const stored = JSON.parse(disk).users.find((user) => user.username === "meladee");
  assert.equal(stored.communityRailInvite.tokenHash.length, 64);
  assert.ok(!("token" in stored.communityRailInvite));

  const statusUrl = `/api/community-rail/invite-status?token=${encodeURIComponent(invite.token)}`;
  const validStatus = await f.call(statusUrl);
  assert.deepEqual(await validStatus.json(), { valid: true });
  assert.equal(validStatus.headers.get("cache-control"), "no-store");
  assert.deepEqual(await (await f.call("/api/community-rail/invite-status?token=invalid")).json(), { valid: false });

  const reused = await f.call("/api/community-rail/invite", { token: invite.token }, inviterCookie);
  assert.equal(reused.status, 200);
  assert.deepEqual(await reused.json(), invite);
  const invalidSignup = await f.call("/api/register", {
    email: "invalid-rail@example.test", displayName: "Invalid Invite",
    password: "original-password", inviteToken: "invalid",
  });
  assert.equal(invalidSignup.status, 400);
  assert.match((await invalidSignup.json()).error, /sign up without it/i);

  const signup = await f.call("/api/register", {
    email: "referred@example.test", displayName: "Referred Member",
    password: "original-password", inviteToken: invite.token,
  });
  assert.equal(signup.status, 201, await signup.text());
  const revoke = await f.call("/api/community-rail/invite", undefined, inviterCookie, "DELETE");
  assert.equal(revoke.status, 200);
  assert.deepEqual(await (await f.call(statusUrl)).json(), { valid: false });

  const verification = await f.mailbox.waitFor("referred@example.test");
  const verified = await f.call("/api/account/verify", { token: verificationToken(verification) });
  assert.equal(verified.status, 200);
  assert.equal((await f.call("/api/account/verify", { token: verificationToken(verification) })).status, 400);
  let rail = await (await f.call("/api/community-rail", undefined, inviterCookie)).json();
  assert.equal(rail.invite.expiresAt, null);
  assert.equal(rail.invite.verifiedSignups, 1);

  const replacement = await f.call("/api/community-rail/invite", {}, inviterCookie);
  assert.equal(replacement.status, 201);
  const expiringInvite = await replacement.json();
  f.advance(7 * 86400000 + 1);
  assert.deepEqual(await (await f.call(`/api/community-rail/invite-status?token=${expiringInvite.token}`)).json(), { valid: false });
  const expiredSignup = await f.call("/api/register", {
    email: "expired-rail@example.test", displayName: "Expired Invite",
    password: "original-password", inviteToken: expiringInvite.token,
  });
  assert.equal(expiredSignup.status, 400);
  const ordinarySignup = await f.call("/api/register", {
    email: "ordinary@example.test", displayName: "Ordinary Member", password: "original-password",
  });
  assert.equal(ordinarySignup.status, 201);
  rail = await (await f.call("/api/community-rail", undefined, inviterCookie)).json();
  assert.equal(rail.invite.expiresAt, null);
  assert.equal(rail.invite.verifiedSignups, 1);
});

function openSocket(base, cookie) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(base.replace(/^http/, "ws") + "/api/chat", { headers: { Cookie: cookie } });
    const timer = setTimeout(() => reject(new Error("WebSocket did not connect.")), 3000);
    socket.once("open", () => { clearTimeout(timer); resolve(socket); });
    socket.once("error", (error) => { clearTimeout(timer); reject(error); });
  });
}

function waitForRailChange(socket) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off("message", receive);
      reject(new Error("Expected community.rail-changed WebSocket invalidation."));
    }, 3000);
    const receive = (raw) => {
      if (JSON.parse(raw.toString()).type !== "community.rail-changed") return;
      clearTimeout(timer);
      socket.off("message", receive);
      resolve();
    };
    socket.on("message", receive);
  });
}

test("rail presence tracks first/last sockets and history honors access and revision checks", async (t) => {
  const f = await fixture(t, { history: true });
  const meladeeCookie = await f.login("meladee", "meladee");
  const holikCookie = await f.login("holik", "holik");
  assert.equal((await f.call("/api/community-rail", undefined)).status, 401);
  await f.call("/api/buddies", { username: "holik" }, meladeeCookie);
  const stored = JSON.parse(readFileSync(f.dataPath, "utf8"));
  const holikBuddyId = stored.friendships.find((friendship) =>
    friendship.ownerId === "user-holik" && friendship.friendUserId === "user-meladee").id;

  const holikSocket = await openSocket(f.base, holikCookie);
  const firstConnected = waitForRailChange(holikSocket);
  const firstMeladeeSocket = await openSocket(f.base, meladeeCookie);
  await firstConnected;
  const secondMeladeeSocket = await openSocket(f.base, meladeeCookie);
  let rail = await (await f.call("/api/community-rail", undefined, holikCookie)).json();
  assert.deepEqual(rail.onlineFriendIds, [holikBuddyId]);
  assert.equal(rail.sharePresence, true);
  assert.deepEqual(rail.mutualFriendUsernames, ["meladee"]);

  firstMeladeeSocket.close();
  await new Promise((resolve) => firstMeladeeSocket.once("close", resolve));
  rail = await (await f.call("/api/community-rail", undefined, holikCookie)).json();
  assert.deepEqual(rail.onlineFriendIds, [holikBuddyId]);

  const lastDisconnected = waitForRailChange(holikSocket);
  secondMeladeeSocket.close();
  await new Promise((resolve) => secondMeladeeSocket.once("close", resolve));
  await lastDisconnected;
  rail = await (await f.call("/api/community-rail", undefined, holikCookie)).json();
  assert.deepEqual(rail.onlineFriendIds, []);

  const thirdMeladeeSocket = await openSocket(f.base, meladeeCookie);
  const visibility = await f.call("/api/community-rail/presence", { visible: false }, meladeeCookie, "PATCH");
  assert.deepEqual(await visibility.json(), { sharePresence: false });
  rail = await (await f.call("/api/community-rail", undefined, holikCookie)).json();
  assert.deepEqual(rail.onlineFriendIds, []);
  await f.call("/api/community-rail/presence", { visible: true }, meladeeCookie, "PATCH");

  rail = await (await f.call("/api/community-rail", undefined, meladeeCookie)).json();
  assert.equal(rail.history.revision, 4);
  assert.deepEqual(rail.history.entries.map((entry) => entry.dubId), ["dub-public"]);
  const played = await f.call("/api/community-rail/history", {
    dubId: "dub-public", revision: rail.history.revision,
  }, meladeeCookie);
  assert.equal(played.status, 200);
  const history = (await played.json()).history;
  assert.equal(history.revision, 4);
  assert.deepEqual(history.entries.map((entry) => entry.dubId), ["dub-public"]);
  const overlappingStart = await f.call("/api/community-rail/history", {
    dubId: "dub-public", revision: 4,
  }, meladeeCookie);
  assert.equal(overlappingStart.status, 200);
  assert.equal((await overlappingStart.json()).history.revision, 4);
  assert.equal((await f.call("/api/community-rail/history", {
    dubId: "dub-private", revision: 4,
  }, meladeeCookie)).status, 404);
  assert.equal((await f.call("/api/community-rail/history", {
    dubId: "dub-pack-private", packId: "pack-private", revision: 4,
  }, meladeeCookie)).status, 404);
  const cleared = await f.call("/api/community-rail/history", undefined, meladeeCookie, "DELETE");
  assert.deepEqual((await cleared.json()).history, { revision: 5, entries: [] });
  assert.equal((await f.call("/api/community-rail/history", {
    dubId: "dub-public", revision: 4,
  }, meladeeCookie)).status, 409);

  thirdMeladeeSocket.close();
  holikSocket.close();
});
