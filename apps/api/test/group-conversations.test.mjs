import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import WebSocket from "ws";
import { createApiServer, createSeedState, normalizeCommunityData } from "../src/server.mjs";
import { changeGroup, createGroup } from "../src/groupConversations.mjs";
import { validateCommunityState } from "../src/communityPostgres.mjs";

function fixture() {
  const data = createSeedState();
  for (let index = 0; index < 21; index++) {
    data.users.push({ ...data.users[1], id: `person-${index}`, username: `person${index}`, displayName: `Person ${index}` });
  }
  for (const person of data.users.slice(1)) {
    data.friendships.push({ id: `friend-${person.id}`, ownerId: "user-meladee", friendUserId: person.id, groups: ["Friends"], unread: 0 });
  }
  return data;
}

async function serverFixture(t, data = fixture()) {
  const directory = mkdtempSync(join(tmpdir(), "cre8-groups-"));
  const dataPath = join(directory, "community.json");
  writeFileSync(dataPath, JSON.stringify(data));
  const pushes = [];
  const server = createApiServer({ dataPath, mediaDirectory: join(directory, "audio"), adminSeed: {}, pushService: {
    send: async (subscription, payload) => { pushes.push({ subscription, payload }); },
  } });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    server.emit("shutdown");
    await new Promise((resolve) => server.close(resolve));
    rmSync(directory, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = (cookie, path, method = "GET", body) => fetch(base + path, { method,
    headers: { cookie, "content-type": "application/json" }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
  const login = async (username) => {
    const response = await request("", "/api/login", "POST", { username, password: username === "meladee" ? "meladee" : "holik" });
    assert.equal(response.status, 200);
    await response.arrayBuffer();
    return response.headers.get("set-cookie").split(";")[0];
  };
  const json = async (cookie, path, method = "GET", body) => {
    const response = await request(cookie, path, method, body);
    const value = await response.json();
    assert.ok(response.ok, `${path}: ${response.status} ${JSON.stringify(value)}`);
    return value;
  };
  return { request, json, login, pushes, base, stored: () => JSON.parse(readFileSync(dataPath, "utf8")) };
}

test("history search finds older direct/group messages without exposing other users, unsent or inaccessible media", async (t) => {
  const data = fixture();
  const oldMessages = [
    { id: "first", sender: "them", text: "Needle first", sentAt: "2026-01-01T10:00:00Z" },
    { id: "second", sender: "them", text: "Needle second", sentAt: "2026-01-01T11:00:00Z" },
    ...Array.from({ length: 35 }, (_, index) => ({ id: `recent-${index}`, sender: "them", text: "Recent message", sentAt: "2026-11-17T12:00:00Z" })),
    { id: "unsent", sender: "them", text: "Deleted-only", unsent: true, sentAt: "2026-11-17T13:00:00Z" },
    { id: "hidden", sender: "them", text: "Hidden-only", dubId: "missing-dub", sentAt: "2026-11-17T14:00:00Z" },
  ];
  data.conversations = [
    { id: "direct-search", ownerId: "user-meladee", buddyId: "friend-user-holik", messages: oldMessages },
    { id: "private-search", ownerId: "user-holik", buddyId: "private-friend", messages: [
      { id: "private", sender: "them", text: "Private-only", sentAt: "2026-11-17T12:00:00Z" },
    ] },
  ];
  data.friendships.push({ id: "private-friend", ownerId: "user-holik", friendUserId: "user-meladee", groups: ["Friends"], unread: 0 });
  const result = createGroup(data, data.users[0], { name: "Search group", userIds: ["user-holik", "person-0"] });
  assert.ok(result.group);
  result.group.messages = oldMessages.map((message, index) => ({ ...message, id: `group-${message.id}`, sequence: index + 1, senderId: "user-meladee" }));
  result.group.nextSequence = result.group.messages.length + 1;
  const api = await serverFixture(t, data);
  const owner = await api.login("meladee");
  const friend = await api.login("holik");
  assert.equal((await api.request("", "/api/conversations/search?q=needle")).status, 401);
  assert.equal((await api.request(owner, "/api/conversations/search?q=%20")).status, 400);
  assert.equal((await api.request(owner, `/api/conversations/search?q=${"x".repeat(201)}`)).status, 400);
  const searchResponse = await api.request(owner, "/api/conversations/search?q=%20NEEDLE%20");
  assert.equal(searchResponse.status, 200);
  assert.equal(searchResponse.headers.get("cache-control"), "private, no-store");
  const matches = (await searchResponse.json()).matches;
  assert.deepEqual(matches, [
    { buddyId: "friend-user-holik", text: "Needle second", sentAt: "2026-01-01T11:00:00Z" },
    { buddyId: `group:${result.group.id}`, text: "Needle second", sentAt: "2026-01-01T11:00:00Z" },
  ]);
  for (const query of ["private-only", "deleted-only", "hidden-only"]) {
    assert.deepEqual((await api.json(owner, `/api/conversations/search?q=${query}`)).matches, []);
  }
  assert.deepEqual((await api.json(friend, "/api/conversations/search?q=needle")).matches, []);
  const snapshot = await api.json(owner, "/api/community");
  assert.ok(!snapshot.conversations.find((conversation) => conversation.buddyId === "friend-user-holik")
    .messages.some((message) => message.text.includes("Needle")));
});

test("groups reserve exactly 20 places, reject stale invitations and migrate without changing direct chats", () => {
  const data = fixture();
  const user = data.users[0];
  assert.ok(createGroup(data, user, { name: "Bad", userIds: [user.id, "user-holik"] }).error);
  const result = createGroup(data, user, { name: "Studio", userIds: data.users.slice(1, 20).map((person) => person.id) });
  assert.ok(result.group);
  const group = result.group;
  assert.equal(changeGroup(data, group, user, "invite", { userId: data.users[20].id }).status, 409);
  const invitation = group.invitations[0];
  assert.equal(changeGroup(data, group, data.users[1], "rename", { name: "Denied" }).status, 404);
  assert.ok(!changeGroup(data, group, user, "cancel", { invitationId: invitation.id }).error);
  assert.equal(changeGroup(data, group, data.users[1], "accept", { invitationId: invitation.id }).status, 404);
  assert.ok(!changeGroup(data, group, user, "invite", { userId: data.users[1].id }).error);
  assert.notEqual(group.invitations.at(-1).id, invitation.id);
  assert.equal(changeGroup(data, group, data.users[1], "accept", { invitationId: invitation.id }).status, 404);
  assert.ok(!changeGroup(data, group, data.users[1], "accept", { invitationId: group.invitations.at(-1).id }).error);
  assert.equal(group.members.length + group.invitations.length, 20);
  assert.equal(changeGroup(data, group, data.users[1], "rename", { name: "Denied" }).status, 403);
  validateCommunityState(data);
  const old = fixture();
  old.schemaVersion = 7; delete old.groupConversations;
  old.conversations.push({ id: "direct", ownerId: user.id, buddyId: "friend-user-holik", messages: [] });
  const direct = structuredClone(old.conversations);
  normalizeCommunityData(old);
  assert.equal(old.schemaVersion, 12);
  assert.deepEqual(old.groupConversations, []);
  assert.deepEqual(old.conversations, direct);
});

test("group invitations gate full history, paging, read state, removal and creator archival", async (t) => {
  const data = fixture();
  data.pushSubscriptions.push({ userId: "user-holik", subscription: { endpoint: "https://synthetic.invalid/holik" } });
  const api = await serverFixture(t, data);
  const owner = await api.login("meladee");
  const friend = await api.login("holik");
  const second = await api.login("person0");
  const stranger = await api.login("person1");
  const created = await api.json(owner, "/api/group-conversations", "POST", { name: "Studio", userIds: ["user-holik", "person-0"] });
  const path = `/api/group-conversations/${created.groupId}`;
  await api.json(owner, `${path}/messages`, "POST", { text: "Before you joined" });
  assert.equal((await api.request(friend, `${path}/messages`)).status, 404);
  const pending = (await api.json(friend, "/api/community")).groupInvitations[0];
  assert.equal(pending.name, "Studio");
  assert.equal((await api.json(friend, "/api/community")).groupConversations.length, 0);
  await api.json(friend, `${path}/accept`, "POST", { invitationId: pending.id });
  const history = await api.json(friend, `${path}/messages`);
  assert.equal(history.messages[0].text, "Before you joined");
  assert.equal(history.messages[0].author.displayName, "Meladee");
  assert.equal((await api.json(friend, "/api/community")).groupConversations[0].unread, 1);
  await api.json(friend, `${path}/read`, "POST");
  assert.equal((await api.json(friend, "/api/community")).groupConversations[0].unread, 0);
  assert.equal((await api.request(stranger, `${path}/messages`)).status, 404);
  assert.equal((await api.request(friend, `${path}/invite`, "POST", { userId: "person-1" })).status, 403);
  const socket = new WebSocket(api.base.replace("http", "ws") + "/api/chat", { headers: { cookie: friend, origin: api.base } });
  await new Promise((resolve, reject) => { socket.once("open", resolve); socket.once("error", reject); });
  const delivered = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Group snapshot was not delivered.")), 3000);
    socket.on("message", (bytes) => {
      const event = JSON.parse(String(bytes));
      if (event.snapshot?.groupConversations.some((group) => group.messages.some((message) => message.text === "Message 0"))) {
        clearTimeout(timer); resolve(event);
      }
    });
  });
  await api.json(owner, `${path}/messages`, "POST", { text: "Message 0" });
  assert.equal((await delivered).snapshot.groupConversations[0].messages.at(-1).sender, "them");
  await new Promise((resolve) => { socket.once("close", resolve); socket.close(); });
  assert.ok(api.pushes.some(({ payload }) => payload.groupId === created.groupId && !payload.buddyId));
  for (let index = 1; index < 31; index++) await api.json(owner, `${path}/messages`, "POST", { text: `Message ${index}` });
  const latest = await api.json(friend, `${path}/messages`);
  assert.equal(latest.messages.length, 30);
  assert.equal(latest.hasMoreMessages, true);
  const older = await api.json(friend, `${path}/messages?before=${latest.messages[0].id}`);
  assert.equal(older.messages.length, 2);
  assert.equal(older.hasMoreMessages, false);
  const sent = await api.json(friend, `${path}/messages`, "POST", { text: "Own message" });
  const messageId = sent.groupConversations[0].messages.at(-1).id;
  assert.equal((await api.request(owner, `${path}/messages/${messageId}`, "DELETE")).status, 404);
  await api.json(friend, `${path}/messages/${messageId}`, "DELETE");
  assert.equal((await api.json(owner, "/api/community")).groupConversations[0].messages.at(-1).unsent, true);
  const secondInvite = (await api.json(second, "/api/community")).groupInvitations[0];
  await api.json(second, `${path}/accept`, "POST", { invitationId: secondInvite.id });
  const windowId = `conversation:group:${created.groupId}`;
  await api.json(second, "/api/workspace", "PUT", { ownerId: "person-0", workspace: { version: 1, dockWidths: {}, playerTrackId: null,
    windows: [{ id: windowId, title: null, frame: { placement: "floating", position: "initial", size: null },
      restoreFrame: null, minimized: false, group: null, order: 0, dockOrder: 0 }] } });
  const beforeRemoval = await api.json(second, "/api/community");
  assert.equal(beforeRemoval.windowWorkspace.windows[0].id, windowId);
  await api.json(owner, `${path}/remove`, "POST", { userId: "person-0" });
  assert.equal((await api.request(second, `${path}/messages`)).status, 404);
  const afterRemoval = await api.json(second, "/api/community");
  assert.equal(afterRemoval.groupConversations.length, 0);
  assert.deepEqual(afterRemoval.windowWorkspace.windows, []);
  assert.ok(afterRemoval.groupRevision > beforeRemoval.groupRevision);
  await api.json(owner, `${path}/invite`, "POST", { userId: "person-1" });
  const stale = (await api.json(stranger, "/api/community")).groupInvitations[0];
  assert.equal((await api.request(owner, `${path}/leave`, "POST")).status, 409);
  await api.json(owner, `${path}/leave`, "POST", { confirm: true });
  assert.equal((await api.json(friend, "/api/community")).groupConversations[0].archived, true);
  assert.equal((await api.request(friend, `${path}/messages`, "POST", { text: "No" })).status, 409);
  assert.equal((await api.request(stranger, `${path}/accept`, "POST", { invitationId: stale.id })).status, 404);
  await api.json(friend, `${path}/leave`, "POST");
  assert.equal((await api.request(friend, `${path}/messages`)).status, 404);
  const stored = api.stored();
  validateCommunityState(stored);
  assert.equal(stored.groupConversations[0].archived, true);
  assert.equal(stored.conversations.length, 0);
  const restarted = await serverFixture(t, stored);
  const restoredOwner = await restarted.login("meladee");
  const restored = await restarted.json(restoredOwner, "/api/community");
  assert.equal(restored.groupConversations[0].archived, true);
  assert.equal(restored.groupRevision, stored.users.find((user) => user.id === "user-meladee").groupRevision);
});

test("group media sharing is atomic and later joins never backfill restricted grants", async (t) => {
  const data = fixture();
  data.users[0].aListApproved = true;
  data.users[1].aListApproved = true;
  const dub = { id: "private-dub", title: "Secret", uploaderId: "user-meladee", artistId: "artist-meladee", distribution: "private",
    uploadedAt: new Date().toISOString(), version: 1, duration: "00:00", tags: [], artwork: "whitelabel" };
  data.dubs.push(dub, { ...dub, id: "alist-dub", distribution: "alist" });
  data.packs.push({ id: "private-pack", title: "Secret pack", ownerId: "user-meladee", kind: "dub", distribution: "private", status: "published",
    dubIds: [dub.id], grants: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
  const api = await serverFixture(t, data);
  const owner = await api.login("meladee"), friend = await api.login("holik"), second = await api.login("person0");
  const created = await api.json(owner, "/api/group-conversations", "POST", { name: "Media", userIds: ["user-holik", "person-0"] });
  const path = `/api/group-conversations/${created.groupId}`;
  const accept = async (cookie) => {
    const invite = (await api.json(cookie, "/api/community")).groupInvitations[0];
    await api.json(cookie, `${path}/accept`, "POST", { invitationId: invite.id });
  };
  await accept(friend);
  await api.json(owner, `${path}/messages`, "POST", { text: "Private", dubId: dub.id });
  await accept(second);
  const historic = (await api.json(second, `${path}/messages`)).messages[0];
  assert.equal(historic.dubId, undefined);
  assert.match(historic.text, /no longer available/);
  const before = api.stored();
  assert.equal((await api.request(owner, `${path}/messages`, "POST", { text: "A-List", dubId: "alist-dub" })).status, 404);
  assert.equal((await api.request(owner, `${path}/messages`, "POST", { text: "Pack", packId: "private-pack" })).status, 409);
  assert.deepEqual(api.stored(), before);
  await api.json(owner, `${path}/messages`, "POST", { text: "Pack", packId: "private-pack", confirmPackAccess: true });
  assert.deepEqual(api.stored().packs[0].grants.map((grant) => grant.userId).sort(), ["person-0", "user-holik"]);
  const snapshot = await api.json(second, "/api/community");
  assert.ok(snapshot.sharedPackIds.includes("private-pack"));
  assert.equal(snapshot.groupConversations[0].messages.at(-1).packId, "private-pack");
});

test("initial release delivery grants only the selected media to invitees and safely replays creation", async (t) => {
  const data = fixture();
  data.dubs.push({ id: "release", title: "Release", uploaderId: "user-meladee", artistId: "artist-meladee",
    distribution: "private", storedAudioName: "release.wav", uploadedAt: new Date().toISOString(), version: 1, duration: "00:00", tags: [], artwork: "whitelabel" });
  data.dubs.push({ ...data.dubs.at(-1), id: "unrelated", title: "Unrelated" });
  data.packs.push({ id: "release-pack", title: "Release pack", ownerId: "user-meladee", kind: "dub", distribution: "private", status: "published",
    dubIds: ["release"], grants: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
  const api = await serverFixture(t, data);
  const owner = await api.login("meladee"), friend = await api.login("holik");
  const body = { name: "Release friends", userIds: ["user-holik", "person-0"], requestId: "initial-release",
    initialShare: { packId: "release-pack", confirmAccess: true } };
  const before = api.stored();
  assert.equal((await api.request(owner, "/api/group-conversations", "POST", { ...body, userIds: ["user-holik", "missing"] })).status, 400);
  assert.equal((await api.request(owner, "/api/group-conversations", "POST", { ...body, initialShare: { packId: "release-pack" } })).status, 400);
  assert.equal((await api.request(owner, "/api/group-conversations", "POST", { ...body, initialShare: { packId: "missing", confirmAccess: true } })).status, 404);
  assert.deepEqual(api.stored(), before);
  const created = await api.json(owner, "/api/group-conversations", "POST", body);
  const replays = await Promise.all([api.json(owner, "/api/group-conversations", "POST", body), api.json(owner, "/api/group-conversations", "POST",
    { ...body, userIds: [...body.userIds].reverse(), initialShare: { confirmAccess: true, packId: "release-pack" } })]);
  assert.ok(replays.every((result) => result.groupId === created.groupId));
  assert.equal(api.stored().groupConversations.length, 1);
  assert.equal(api.stored().groupConversations[0].messages.length, 1);
  assert.equal(api.stored().conversations.length, 0);
  assert.deepEqual(api.stored().packs[0].grants.map((grant) => grant.userId).sort(), ["person-0", "user-holik"]);
  const pending = await api.json(friend, "/api/community");
  assert.equal(pending.groupConversations.length, 0);
  assert.ok(pending.packs.some((pack) => pack.id === "release-pack"));
  assert.equal((await api.request(friend, `/api/group-conversations/${created.groupId}/messages`)).status, 404);
  await api.json(owner, `/api/group-conversations/${created.groupId}/messages`, "POST", { text: "Other media", dubId: "unrelated" });
  await api.json(friend, `/api/group-conversations/${created.groupId}/accept`, "POST", { invitationId: pending.groupInvitations[0].id });
  const history = await api.json(friend, `/api/group-conversations/${created.groupId}/messages`);
  assert.equal(history.messages[0].packId, "release-pack");
  assert.equal(history.messages[1].dubId, undefined);
  assert.equal((await api.request(owner, "/api/group-conversations", "POST", { ...body, name: "Different" })).status, 409);
  validateCommunityState(api.stored());
  const restarted = await serverFixture(t, api.stored());
  const restoredOwner = await restarted.login("meladee");
  assert.equal((await restarted.json(restoredOwner, "/api/group-conversations", "POST", body)).groupId, created.groupId);
  const track = await api.json(owner, "/api/group-conversations", "POST", { ...body, requestId: "initial-track",
    initialShare: { dubId: "release", confirmAccess: true } });
  assert.equal(track.snapshot.groupConversations.find((group) => group.id === track.groupId).messages[0].dubId, "release");
});

test("individual delivery request keys prevent duplicate messages and reject changed retry payloads", async (t) => {
  const api = await serverFixture(t);
  const owner = await api.login("meladee"), friend = await api.login("holik");
  const ownerState = await api.json(owner, "/api/community");
  const buddyId = ownerState.buddies.find((buddy) => buddy.username === "holik").id;
  const path = `/api/conversations/${buddyId}/messages`;
  const body = { text: "One delivery", requestId: "individual-delivery" };
  await Promise.all([api.json(owner, path, "POST", body), api.json(owner, path, "POST", body)]);
  const current = await api.json(friend, "/api/community");
  assert.equal(current.conversations.flatMap((entry) => entry.messages).filter((message) => message.text === body.text).length, 1);
  assert.equal(current.conversations.flatMap((entry) => entry.messages).some((message) => message.deliveryRequest), false);
  assert.equal((await api.request(owner, path, "POST", { ...body, text: "Changed" })).status, 409);
  validateCommunityState(api.stored());
  const restarted = await serverFixture(t, api.stored());
  const restoredOwner = await restarted.login("meladee");
  assert.equal((await restarted.request(restoredOwner, path, "POST", body)).status, 200);
});
