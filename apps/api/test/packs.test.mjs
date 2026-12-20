import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { createApiServer, initializeData } from "../src/server.mjs";
import { storedZip } from "../src/zipStore.mjs";
import { createTestAccountEmail, attachTestMailbox, detachTestMailbox, verifyTestAccount } from "./helpers/accountMail.mjs";

async function startServer({ approveOwner = false, approveViewer = false, seed } = {}) {
  const mailbox = createTestAccountEmail();
  const directory = resolve("apps/api/data", `.pack-test-${randomUUID()}`);
  mkdirSync(directory, { recursive: true });
  if (approveOwner || approveViewer || seed) {
    const dataPath = join(directory, "community.json");
    const data = initializeData(dataPath, join(directory, "audio"));
    if (approveOwner) data.users.find((user) => user.username === "meladee").aListApproved = true;
    if (approveViewer) data.users.find((user) => user.username === "holik").aListApproved = true;
    seed?.(data, join(directory, "audio"));
    writeFileSync(dataPath, JSON.stringify(data));
  }
  const server = createApiServer({
    accountEmail: mailbox,
    dataPath: join(directory, "community.json"),
    mediaDirectory: join(directory, "audio"),
    publicAudioDirectory: join(directory, "seed-audio"),
    webDirectory: join(directory, "web"),
    adminDirectory: join(directory, "admin"),
    guidesDirectory: join(directory, "guides"),
    pushService: null,
  });
  await new Promise((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  attachTestMailbox(baseUrl, mailbox);
  return {
    server,
    directory,
    baseUrl,
    close: () => new Promise((resolveClose, rejectClose) =>
      server.close((error) => { detachTestMailbox(baseUrl); error ? rejectClose(error) : resolveClose(); })),
  };
}

async function login(baseUrl, username, password) {
  const response = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  assert.equal(response.status, 200);
  return response.headers.get("set-cookie").split(";")[0];
}

async function register(baseUrl, username) {
  const response = await fetch(`${baseUrl}/api/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      username,
      email: `${username}@example.test`, isArtist: true,
      displayName: "Pack Recipient",
      genre: "Garage",
      password: "long-enough-password",
    }),
  });
  assert.equal(response.status, 201);
  await verifyTestAccount(baseUrl, `${username}@example.test`);
  return response.headers.get("set-cookie").split(";")[0];
}

async function api(baseUrl, cookie, path, method = "GET", body) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return response;
}

async function uploadAudio(baseUrl, cookie, name = "sample.mp3") {
  const response = await fetch(`${baseUrl}/api/uploads`, {
    method: "POST",
    headers: { cookie, "x-file-name": name, "content-type": "audio/mpeg" },
    body: Buffer.from("safe audio fixture"),
  });
  assert.equal(response.status, 201);
  return (await response.json()).uploadId;
}

async function uploadArtwork(baseUrl, cookie) {
  const response = await fetch(`${baseUrl}/api/uploads?type=artwork`, {
    method: "POST",
    headers: { cookie, "x-file-name": "cover.png", "content-type": "image/png" },
    body: Buffer.from("pack cover fixture"),
  });
  assert.equal(response.status, 201);
  return (await response.json()).uploadId;
}

test("private stem bundles accept mixed or preset-only files and authorize Messenger downloads", async () => {
  const context = await startServer();
  try {
    const url = context.baseUrl;
    const owner = await login(url, "meladee", "meladee");
    const viewer = await login(url, "holik", "holik");
    const stage = (type, name, body) => fetch(`${url}/api/uploads?type=${type}`, {
      method: "POST", headers: { cookie: owner, "x-file-name": encodeURIComponent(name) }, body,
    });
    const chunks = [];
    for await (const chunk of storedZip([{ name: "preset.txt", content: "preset" }])) chunks.push(chunk);
    const zip = Buffer.concat(chunks);
    assert.equal((await stage("preset", "invalid.zip", "not a ZIP")).status, 400);
    const presetResponse = await stage("preset", "Synth.zip", zip);
    assert.equal(presetResponse.status, 201);
    const { uploadId: preset } = await presetResponse.json();
    const stemResponse = await stage("stem", "Stem.wav", "fixture audio");
    assert.equal(stemResponse.status, 201);
    const { uploadId: stem } = await stemResponse.json();
    const body = { title: "Mixed bundle", requestId: "mixed", files: [{ uploadId: preset }, { uploadId: stem, durationSeconds: 12 }] };
    const created = await api(url, owner, "/api/stems-presets", "POST", body);
    assert.equal(created.status, 201);
    const { pack } = await created.json();
    assert.equal(pack.distribution, "private");
    assert.equal(pack.items.length, 1);
    assert.equal(pack.presets.length, 1);
    assert.equal(pack.licence, "");
    const retry = await api(url, owner, "/api/stems-presets", "POST", body);
    assert.equal(retry.status, 200);
    assert.equal((await retry.json()).pack.id, pack.id);
    assert.equal((await api(url, owner, "/api/stems-presets", "POST", { ...body, requestId: "duplicate" })).status, 400);
    assert.equal((await api(url, viewer, pack.presets[0].downloadUrl)).status, 404);
    assert.equal((await api(url, viewer, pack.items[0].dub.audioUrl)).status, 404);
    const { buddies } = await (await api(url, owner, "/api/buddies", "POST", { username: "holik" })).json();
    const buddy = buddies.find((entry) => entry.username === "holik");
    const send = { text: "One bundle", packId: pack.id, confirmPackAccess: true, requestId: "bundle-send" };
    assert.equal((await api(url, owner, `/api/conversations/${buddy.id}/messages`, "POST", send)).status, 201);
    const download = await api(url, viewer, pack.presets[0].downloadUrl);
    assert.equal(download.headers.get("content-type"), "application/zip");
    assert.deepEqual(Buffer.from(await download.arrayBuffer()), zip);
    const path = `/api/packs/${pack.id}`;
    const track = `/api/dubs/${pack.items[0].dub.id}`;
    assert.equal((await api(url, viewer, path, "PATCH", { allowDownloads: false })).status, 404);
    assert.equal((await api(url, owner, path, "PATCH", { allowDownloads: false })).status, 200);
    assert.equal((await api(url, viewer, pack.presets[0].downloadUrl)).status, 404);
    assert.equal((await api(url, viewer, path + "/archive")).status, 403);
    assert.equal((await api(url, viewer, path + "/download", "POST", {})).status, 403);
    assert.equal((await api(url, viewer, track + "/download", "POST", {})).status, 403);
    assert.equal((await api(url, viewer, track + "/audio?download=1")).status, 403);
    assert.equal((await api(url, viewer, track + "/audio")).status, 200);
    for (const method of ["POST", "POST", "DELETE"]) {
      assert.equal((await api(url, viewer, path + "/like", method, {})).status, 200);
      const refreshed = (await (await api(url, viewer, path)).json()).pack.items[0].dub;
      assert.equal(refreshed.likedByCurrentUser, method === "POST");
      assert.equal(refreshed.downloads, 0);
      assert.equal(refreshed.likes, method === "POST" ? 1 : 0);
    }
    assert.equal((await api(url, owner, path, "PATCH", { allowDownloads: true })).status, 200);
    const archive = await api(url, viewer, `/api/packs/${pack.id}/archive`);
    assert.equal(archive.status, 200);
    assert.ok(Buffer.from(await archive.arrayBuffer()).includes(zip));
    assert.equal((await api(url, owner, `/api/packs/${pack.id}/grants/user-holik`, "DELETE")).status, 200);
    assert.equal((await api(url, viewer, pack.presets[0].downloadUrl)).status, 404);
    const lateViewer = await register(url, `bundle-friend-${randomUUID().slice(0, 8)}`);
    const { member: lateMember } = await (await api(url, lateViewer, "/api/community")).json();
    assert.equal((await api(url, owner, "/api/buddies", "POST", { username: lateMember.username })).status, 200);
    const group = await api(url, owner, "/api/group-conversations", "POST", { name: "Preset exchange", userIds: ["user-holik", lateMember.id] });
    assert.equal(group.status, 201);
    const groupPath = `/api/group-conversations/${(await group.json()).groupId}`;
    async function joinGroup(cookie) {
      const { groupInvitations } = await (await api(url, cookie, "/api/community")).json();
      assert.equal((await api(url, cookie, `${groupPath}/accept`, "POST", { invitationId: groupInvitations[0].id })).status, 200);
    }
    await joinGroup(viewer);
    assert.equal((await api(url, owner, `${groupPath}/messages`, "POST", send)).status, 201);
    assert.equal((await api(url, viewer, pack.presets[0].downloadUrl)).status, 200);
    await joinGroup(lateViewer);
    assert.equal((await api(url, lateViewer, pack.presets[0].downloadUrl)).status, 404);
    const standalone = await stage("preset", "Another.zip", zip);
    const onlyZip = await api(url, owner, "/api/stems-presets", "POST", { title: "Preset bundle", requestId: "preset-only",
      files: [{ uploadId: (await standalone.json()).uploadId }] });
    assert.equal(onlyZip.status, 201);
    const { pack: presetPack } = await onlyZip.json();
    assert.deepEqual(presetPack.items, []);
    assert.equal((await api(url, owner, `/api/packs/${presetPack.id}/archive`)).status, 200);
  } finally {
    await context.close();
    rmSync(context.directory, { recursive: true, force: true });
  }
});

test("v10 migration makes published Worldwide and A-List sample packs private without changing standalone vocals", async () => {
  const context = await startServer({ approveViewer: true, seed(data, mediaDirectory) {
    data.schemaVersion = 10;
    const artist = data.artists.find((item) => item.id === "artist-meladee");
    const makeTrack = (id, distribution, fields = {}) => ({
      id, title: id, artistId: artist.id, uploaderId: artist.userId, distribution,
      audioSource: "upload", audioFileName: "stem.wav", storedAudioName: "stem.wav", duration: "0:12", ...fields,
    });
    const makePack = (id, status, distribution, dubIds) => ({
      id, kind: "sample", title: id, status, distribution, dubIds, ownerId: artist.userId,
      grants: [], licence: "Original works only",
    });
    mkdirSync(mediaDirectory, { recursive: true });
    writeFileSync(join(mediaDirectory, "stem.wav"), Buffer.from("test audio"));
    data.dubs.push(makeTrack("world-stem", "worldwide"), makeTrack("alist-stem", "alist"),
      makeTrack("world-vocal", "worldwide", { mediaKind: "vocal" }),
      makeTrack("draft-stem", "private", { draftPackId: "draft", draftAudience: { distribution: "alist", aListPublic: false } }));
    data.packs.push(makePack("world", "published", "worldwide", ["world-stem", "world-vocal"]),
      makePack("exclusive", "published", "alist", ["alist-stem"]), makePack("draft", "draft", "alist", ["draft-stem"]));
  } });
  try {
    const owner = await login(context.baseUrl, "meladee", "meladee");
    const viewer = await login(context.baseUrl, "holik", "holik");
    for (const [id, track] of [["world", "world-stem"], ["exclusive", "alist-stem"]]) {
      assert.equal((await api(context.baseUrl, null, `/api/public/packs/${id}`)).status, 404);
      assert.equal((await api(context.baseUrl, viewer, `/api/packs/${id}`)).status, 404);
      assert.equal((await api(context.baseUrl, viewer, `/api/dubs/${track}/audio`)).status, 404);
      const { pack } = await (await api(context.baseUrl, owner, `/api/packs/${id}`)).json();
      assert.equal(pack.distribution, "private");
      assert.equal(pack.kind, "stems-presets");
      assert.equal(pack.items[0].dub.distribution, "private");
    }
    assert.equal((await api(context.baseUrl, viewer, "/api/dubs/world-vocal/audio")).status, 200);
    assert.equal((await api(context.baseUrl, owner, "/api/packs/world", "PATCH", { title: "Keep both tracks" })).status, 200);
    assert.equal((await api(context.baseUrl, owner, "/api/packs/draft/publish", "POST", {})).status, 200);
    assert.equal((await api(context.baseUrl, viewer, "/api/dubs/draft-stem/audio")).status, 404);
    const stored = JSON.parse(readFileSync(join(context.directory, "community.json"), "utf8"));
    assert.equal(stored.schemaVersion, 12);
    assert.equal(stored.dubs.find((dub) => dub.id === "world-vocal").distribution, "worldwide");
  } finally {
    await context.close();
    rmSync(context.directory, { recursive: true, force: true });
  }
});

test("unapproved artists publish A-List Dub and Vocal packs without granting outsiders access", async () => {
  const context = await startServer({ approveViewer: true });
  try {
    const owner = await login(context.baseUrl, "meladee", "meladee");
    const viewer = await login(context.baseUrl, "holik", "holik");
    const outsider = await register(context.baseUrl, `alist-pack-${randomUUID().slice(0, 8)}`);
    const snapshot = async (cookie) => (await (await api(context.baseUrl, cookie, "/api/community")).json());
    const owned = await snapshot(owner);
    assert.equal(owned.member.aListApproved, false);
    const artistId = owned.artists[0].id;
    for (const kind of ["dub", "vocal"]) {
      assert.equal((await api(context.baseUrl, owner, "/api/packs", "POST", {
        kind, distribution: "alist", aListPublic: true,
      })).status, 400);
      const created = await api(context.baseUrl, owner, "/api/packs", "POST", {
        title: `Exclusive ${kind}`, kind, distribution: "alist", licence: "Original works only",
        artworkUploadId: undefined,
      });
      assert.equal(created.status, 201);
      const { pack } = await created.json();
      const path = `/api/packs/${pack.id}`;
      const changed = await api(context.baseUrl, owner, path, "PATCH", {
        artworkUploadId: await uploadArtwork(context.baseUrl, owner),
      });
      assert.equal(changed.status, 200);
      const added = await api(context.baseUrl, owner, `${path}/tracks`, "POST", {
        title: `${kind} file`, artistId, uploadId: await uploadAudio(context.baseUrl, owner),
        durationSeconds: 12, requestId: randomUUID(),
      });
      assert.equal(added.status, 201);
      assert.equal((await api(context.baseUrl, viewer, path)).status, 404);
      assert.equal((await api(context.baseUrl, owner, `${path}/publish`, "POST", {})).status, 200);
      const published = (await (await api(context.baseUrl, owner, path)).json()).pack;
      const dub = published.items[0].dub;
      assert.equal(dub.mediaKind, kind);
      assert.equal(dub.distribution, "alist");
      for (const cookie of [owner, viewer]) {
        assert.ok((await snapshot(cookie)).packs.some((item) => item.id === pack.id));
        assert.equal((await api(context.baseUrl, cookie, published.artworkUrl)).status, 200);
        assert.equal((await api(context.baseUrl, cookie, dub.audioUrl)).status, 200);
        const download = await api(context.baseUrl, cookie, `${path}/download`, "POST", {});
        assert.equal(download.status, 200);
        const archive = await api(context.baseUrl, cookie, (await download.json()).downloadUrl);
        assert.equal(archive.status, 200);
        await archive.arrayBuffer();
        assert.equal((await api(context.baseUrl, cookie, `/api/public/packs/${pack.id}`)).status, 200);
      }
      for (const cookie of [null, outsider]) {
        for (const resource of [path, `/api/public/packs/${pack.id}`, published.artworkUrl, dub.audioUrl]) {
          assert.ok([401, 404].includes((await api(context.baseUrl, cookie, resource)).status));
        }
        assert.ok([401, 404].includes((await api(context.baseUrl, cookie, `${path}/download`, "POST", {})).status));
      }
      assert.equal((await snapshot(outsider)).packs.some((item) => item.id === pack.id), false);
      const worldwide = await api(context.baseUrl, viewer, `/api/dubs/search?distribution=feed&mediaKind=${kind}`);
      assert.equal((await worldwide.json()).dubs.some((item) => item.id === dub.id), false);
      const exclusive = await api(context.baseUrl, viewer, `/api/dubs/search?distribution=alist&mediaKind=${kind}`);
      assert.ok((await exclusive.json()).dubs.some((item) => item.id === dub.id));
    }
  } finally {
    await context.close();
    rmSync(context.directory, { recursive: true, force: true });
  }
});

test("owned draft files are available for playback without leaking into discovery or other accounts", async () => {
  const context = await startServer();
  try {
    const owner = await login(context.baseUrl, "meladee", "meladee");
    const other = await login(context.baseUrl, "holik", "holik");
    const snapshot = async (cookie) => (await (await api(context.baseUrl, cookie, "/api/community")).json());
    const artistId = (await snapshot(owner)).artists[0].id;
    const created = await api(context.baseUrl, owner, "/api/packs", "POST", { title: "Work in progress", kind: "dub", distribution: "worldwide" });
    const { pack } = await created.json();
    const added = await api(context.baseUrl, owner, `/api/packs/${pack.id}/tracks`, "POST", {
      title: "Draft sound", artistId, uploadId: await uploadAudio(context.baseUrl, owner), durationSeconds: 12, requestId: randomUUID(),
    });
    assert.equal(added.status, 201);
    const owned = await snapshot(owner);
    const draft = owned.draftDubs.find((dub) => dub.title === "Draft sound");
    assert.ok(draft?.audioUrl);
    assert.equal(owned.dubs.some((dub) => dub.id === draft.id), false);
    assert.equal((await snapshot(other)).draftDubs.some((dub) => dub.id === draft.id), false);
    assert.equal((await api(context.baseUrl, owner, draft.audioUrl)).status, 200);
    assert.equal((await api(context.baseUrl, other, draft.audioUrl)).status, 404);
    const search = await api(context.baseUrl, other, "/api/dubs/search?q=Draft");
    assert.equal(search.status, 200);
    assert.equal(JSON.stringify(await search.json()).includes(draft.id), false);
  } finally {
    await context.close();
    rmSync(context.directory, { recursive: true, force: true });
  }
});

test("Messenger shares all three pack types without replacing private grants and enforces recipient access", async () => {
  const context = await startServer({ approveOwner: true });
  try {
    const owner = await login(context.baseUrl, "meladee", "meladee");
    const recipient = await register(context.baseUrl, `chat-pack-${randomUUID().slice(0, 8)}`);
    const third = await register(context.baseUrl, `chat-third-${randomUUID().slice(0, 8)}`);
    const snapshot = async (cookie) => (await (await api(context.baseUrl, cookie, "/api/community")).json());
    const recipientUser = (await snapshot(recipient)).member;
    const thirdUser = (await snapshot(third)).member;
    async function addFriend(cookie, username) {
      const response = await api(context.baseUrl, cookie, "/api/buddies", "POST", { username });
      assert.equal(response.status, 200);
      return (await response.json()).buddies.find((buddy) => buddy.username === username).id;
    }
    const buddyId = await addFriend(owner, recipientUser.username);
    const thirdBuddyId = await addFriend(owner, thirdUser.username);
    const forwardBuddyId = await addFriend(recipient, thirdUser.username);
    const artistId = (await snapshot(owner)).artists[0].id;
    for (const kind of ["dub", "stems-presets", "vocal"]) {
      for (const distribution of ["private", "worldwide", "alist"]) {
        const created = await api(context.baseUrl, owner, "/api/packs", "POST", {
          title: `${kind} Messenger ${distribution}`, kind, distribution, licence: "Original productions only.",
        });
        if (kind === "stems-presets" && distribution !== "private") {
          assert.equal(created.status, 400);
          assert.match((await created.json()).error, /Private only/);
          continue;
        }
        assert.equal(created.status, 201);
        const pack = (await created.json()).pack;
        const messagePath = `/api/conversations/${buddyId}/messages`;
        assert.equal((await api(context.baseUrl, owner, messagePath, "POST", { text: "Draft", packId: pack.id })).status, 404);
        const added = await api(context.baseUrl, owner, `/api/packs/${pack.id}/tracks`, "POST", {
          uploadId: await uploadAudio(context.baseUrl, owner), title: "Pack sound", artistId,
          tags: ["Garage"], durationSeconds: 12, requestId: randomUUID(),
        });
        assert.equal(added.status, 201);
        assert.equal((await api(context.baseUrl, owner, `/api/packs/${pack.id}/publish`, "POST", {})).status, 200);
        if (distribution === "alist") {
          assert.equal((await api(context.baseUrl, owner, messagePath, "POST", {
            text: "Restricted", packId: pack.id, confirmPackAccess: true,
          })).status, 403);
          continue;
        }
        if (distribution === "private") {
          assert.equal((await api(context.baseUrl, owner, messagePath, "POST", { text: "Private", packId: pack.id })).status, 409);
          assert.equal((await api(context.baseUrl, owner, messagePath, "POST", {
            text: "Invalid attachment", packId: pack.id, dubId: "other", confirmPackAccess: true,
          })).status, 400);
          assert.equal((await snapshot(recipient)).packs.some((item) => item.id === pack.id), false);
          const existing = await api(context.baseUrl, owner, `/api/conversations/${thirdBuddyId}/messages`, "POST", {
            text: "Existing recipient", packId: pack.id, confirmPackAccess: true,
          });
          assert.equal(existing.status, 201);
        }
        const sent = await api(context.baseUrl, owner, messagePath, "POST", { text: "Pack", packId: pack.id, confirmPackAccess: true });
        assert.equal(sent.status, 201);
        const senderMessage = (await sent.json()).conversations.find((item) => item.buddyId === buddyId).messages.find((message) => message.packId === pack.id);
        assert.ok(senderMessage);
        const received = await snapshot(recipient);
        assert.ok(received.packs.some((item) => item.id === pack.id));
        const receivedPack = received.packs.find((item) => item.id === pack.id);
        assert.ok(received.sharedPackIds.includes(pack.id));
        assert.equal((await snapshot(owner)).sharedPackIds.includes(pack.id), false);
        for (const { dub } of receivedPack.items) {
          assert.ok(received.sharedDubIds.includes(dub.id), "Received pack files must appear in shared media");
          assert.equal(received.dubs.find((item) => item.id === dub.id).mediaKind, kind);
          assert.equal((await snapshot(owner)).sharedDubIds.includes(dub.id), false, "Sending a pack does not mark its files as received by the sender");
        }
        assert.ok(received.conversations.some((item) => item.messages.some((message) => message.packId === pack.id)));
        if (kind === "stems-presets") {
          for (let index = 0; index < 55; index++) {
            assert.equal((await api(context.baseUrl, owner, messagePath, "POST", { text: `Later message ${index}` })).status, 201);
          }
          const paged = await snapshot(recipient);
          assert.equal(paged.conversations.some((item) => item.messages.some((message) => message.packId === pack.id)), false);
          assert.ok(receivedPack.items.every(({ dub }) => paged.sharedDubIds.includes(dub.id)), "Pack receipt must not depend on the loaded Messenger page");
          assert.ok(paged.sharedPackIds.includes(pack.id));
        }
        const forwarded = await api(context.baseUrl, recipient, `/api/conversations/${forwardBuddyId}/messages`, "POST", {
          text: "Forward", packId: pack.id, confirmPackAccess: true,
        });
        assert.equal(forwarded.status, distribution === "private" ? 404 : 201);
        if (distribution === "private") {
          const details = await (await api(context.baseUrl, owner, `/api/packs/${pack.id}`)).json();
          assert.deepEqual(new Set(details.pack.grants.map((grant) => grant.id)), new Set([recipientUser.id, thirdUser.id]));
        }
        assert.equal((await api(context.baseUrl, owner, messagePath, "POST", { text: "Invalid", packId: pack.id, dubId: "other" })).status, 400);
        assert.equal((await api(context.baseUrl, owner, `${messagePath}/${senderMessage.id}`, "DELETE")).status, 200);
        const unsent = (await snapshot(recipient)).conversations.flatMap((item) => item.messages).find((message) => message.id === senderMessage.id);
        if (kind === "stems-presets") {
          assert.equal(unsent, undefined, "Older messages remain outside the loaded page");
        } else {
          assert.equal(unsent.unsent, true);
          assert.equal(unsent.packId, undefined);
        }
        assert.ok((await snapshot(recipient)).packs.some((item) => item.id === pack.id), "Unsend does not revoke pack access");
        if (distribution === "private") {
          const granted = await snapshot(recipient);
          assert.ok(receivedPack.items.every(({ dub }) => granted.sharedDubIds.includes(dub.id)), "Private grants keep received files visible after unsend");
        }
        if (distribution === "private") {
          assert.equal((await api(context.baseUrl, owner, messagePath, "POST", { text: "Again", packId: pack.id })).status, 201);
          assert.equal((await api(context.baseUrl, owner, `/api/packs/${pack.id}/grants/${recipientUser.id}`, "DELETE")).status, 200);
          const revoked = await snapshot(recipient);
          assert.equal(revoked.packs.some((item) => item.id === pack.id), false);
          assert.equal(revoked.sharedPackIds.includes(pack.id), false);
          assert.ok(receivedPack.items.every(({ dub }) => !revoked.sharedDubIds.includes(dub.id)), "Revoked pack files must disappear from shared media");
          assert.equal(revoked.conversations.some((item) => item.messages.some((message) => message.packId === pack.id)), false);
        }
      }
    }
  } finally {
    await context.close();
    rmSync(context.directory, { recursive: true, force: true });
  }
});

test("vocal uploads and pack classification persist independently of audience with Vocal priority", async () => {
  const context = await startServer();
  try {
    const owner = await login(context.baseUrl, "meladee", "meladee");
    const recipient = await register(context.baseUrl, `vocal-vault-${randomUUID().slice(0, 8)}`);
    const snapshot = async (cookie) => (await (await api(context.baseUrl, cookie, "/api/community")).json());
    const artistId = (await snapshot(owner)).artists[0].id;
    const metadata = { title: "Vocal take", artistId, mediaKind: "vocal", distribution: "private", tags: ["Vocal"], durationSeconds: 12, message: "Original vocal" };
    const created = await api(context.baseUrl, owner, "/api/dubs", "POST", {
      ...metadata, uploadId: await uploadAudio(context.baseUrl, owner, "vocal.mp3"),
    });
    assert.equal(created.status, 201);
    const vocal = await created.json();
    assert.equal(vocal.mediaKind, "vocal");
    assert.equal((await snapshot(recipient)).dubs.some((item) => item.id === vocal.id), false);
    assert.equal((await api(context.baseUrl, owner, "/api/dubs", "POST", { mediaKind: "invalid" })).status, 400);
    assert.equal((await api(context.baseUrl, owner, `/api/dubs/${vocal.id}`, "PATCH", { ...metadata, mediaKind: "invalid" })).status, 400);
    const makePack = async (kind) => {
      const response = await api(context.baseUrl, owner, "/api/packs", "POST", { title: `${kind} release`, kind, distribution: "private" });
      assert.equal(response.status, 201);
      return (await response.json()).pack.id;
    };
    const samplePack = await makePack("stems-presets");
    const vocalPack = await makePack("vocal");
    for (const id of [samplePack, vocalPack]) {
      assert.equal((await api(context.baseUrl, owner, `/api/packs/${id}`, "PATCH", { dubIds: [vocal.id] })).status, 200);
      assert.equal((await api(context.baseUrl, owner, `/api/packs/${id}/publish`, "POST", {})).status, 400);
      assert.equal((await api(context.baseUrl, owner, `/api/packs/${id}`, "PATCH", { licence: "Original productions; no resale." })).status, 200);
    }
    assert.equal((await api(context.baseUrl, owner, `/api/packs/${samplePack}/publish`, "POST", {})).status, 200);
    assert.equal((await snapshot(owner)).dubs.find((item) => item.id === vocal.id).mediaKind, "vocal");
    const edit = await api(context.baseUrl, owner, `/api/dubs/${vocal.id}`, "PATCH", { ...metadata, mediaKind: "dub" });
    assert.equal(edit.status, 200);
    assert.equal((await edit.json()).mediaKind, "stems-presets", "Unpublished Vocal Pack does not classify");
    assert.equal((await api(context.baseUrl, owner, `/api/packs/${vocalPack}/publish`, "POST", {})).status, 409);
    assert.equal((await api(context.baseUrl, owner, `/api/dubs/${vocal.id}`, "PATCH", metadata)).status, 200);
    assert.equal((await api(context.baseUrl, owner, `/api/packs/${vocalPack}/publish`, "POST", {})).status, 200);
    assert.equal((await snapshot(owner)).dubs.find((item) => item.id === vocal.id).mediaKind, "vocal");
    const search = await api(context.baseUrl, owner, "/api/dubs/search?distribution=feed&distributionType=private&mediaKind=vocal&q=vocal%20release");
    assert.equal(search.status, 200);
    assert.deepEqual((await search.json()).dubs.map((item) => item.id), [vocal.id]);
    assert.equal((await api(context.baseUrl, null, `/api/public/dubs/${vocal.id}`)).status, 404);
    assert.equal((await api(context.baseUrl, owner, `/api/packs/${vocalPack}`, "PATCH", { licence: "" })).status, 400);
    const releasePath = `/api/packs/${vocalPack}`;
    const singlePath = `/api/dubs/${vocal.id}`;
    for (const allowDownloads of [false, true]) {
      const changed = await api(context.baseUrl, owner, releasePath + "/tracks/" + vocal.id, "PATCH", { allowDownloads });
      assert.equal(changed.status, 200);
      assert.equal((await changed.json()).pack.canDownload, allowDownloads);
    }
    assert.equal((await api(context.baseUrl, owner, releasePath, "PATCH", { allowDownloads: false })).status, 200);
    assert.equal((await api(context.baseUrl, owner, singlePath + "/download", "POST", {})).status, 200);
    assert.equal((await api(context.baseUrl, owner, releasePath, "PATCH", { allowDownloads: true })).status, 200);
    assert.equal((await api(context.baseUrl, owner, singlePath, "PATCH", { ...metadata, mediaKind: undefined, allowDownloads: false })).status, 200);
    for (const endpoint of [singlePath, releasePath]) {
      assert.equal((await api(context.baseUrl, owner, endpoint + "/download", "POST", {})).status, 403);
    }
    assert.equal((await api(context.baseUrl, owner, releasePath + "/archive")).status, 403);
    assert.equal((await api(context.baseUrl, owner, singlePath + "/like", "DELETE")).status, 200);
    assert.equal((await api(context.baseUrl, owner, singlePath + "/like", "POST", {})).status, 200);
    assert.equal((await api(context.baseUrl, owner, singlePath, "PATCH", { ...metadata, mediaKind: undefined, allowDownloads: true })).status, 200);
    const download = await (await api(context.baseUrl, owner, `/api/packs/${vocalPack}/download`, "POST", {})).json();
    const zip = await api(context.baseUrl, owner, download.downloadUrl);
    assert.equal(zip.status, 200);
    assert.ok(Buffer.from(await zip.arrayBuffer()).includes(Buffer.from("LICENCE.txt")));
    assert.equal((await api(context.baseUrl, owner, `/api/dubs/${vocal.id}`, "PATCH", { ...metadata, mediaKind: undefined })).status, 200);
    assert.equal(initializeData(join(context.directory, "community.json"), join(context.directory, "audio"))
      .dubs.find((item) => item.id === vocal.id).mediaKind, "vocal", "Metadata edits preserve the stored explicit type");
    assert.equal((await api(context.baseUrl, owner, `/api/packs/${vocalPack}`, "DELETE")).status, 200);
    assert.equal((await snapshot(owner)).dubs.find((item) => item.id === vocal.id).mediaKind, "vocal");
    assert.equal((await api(context.baseUrl, owner, `/api/packs/${samplePack}`, "DELETE")).status, 200);
    assert.equal((await snapshot(owner)).dubs.find((item) => item.id === vocal.id).mediaKind, "vocal");
    assert.equal((await api(context.baseUrl, owner, `/api/dubs/${vocal.id}`, "PATCH", metadata)).status, 200);
    assert.equal((await snapshot(owner)).dubs.find((item) => item.id === vocal.id).mediaKind, "vocal");
    assert.equal(initializeData(join(context.directory, "community.json"), join(context.directory, "audio"))
      .dubs.find((item) => item.id === vocal.id).mediaKind, "vocal", "Explicit Vocal type survives persisted data initialization");
  } finally {
    await context.close();
    rmSync(context.directory, { recursive: true, force: true });
  }
});

test("sample membership remains pack-derived and typed packs reject incompatible files", async () => {
  const context = await startServer();
  try {
    const owner = await login(context.baseUrl, "meladee", "meladee");
    const recipient = await register(context.baseUrl, `sample-vault-${randomUUID().slice(0, 8)}`);
    const snapshot = async (cookie) => (await (await api(context.baseUrl, cookie, "/api/community")).json());
    const artistId = (await snapshot(owner)).artists[0].id;
    async function createPack(kind, distribution = "worldwide") {
      const response = await api(context.baseUrl, owner, "/api/packs", "POST", {
        kind, distribution, title: `${kind === "stems-presets" ? "Stems/Presets" : kind} vault release`, licence: "Original works only.",
      });
      assert.equal(response.status, 201);
      return (await response.json()).pack.id;
    }
    async function addTrack(packId, title) {
      const response = await api(context.baseUrl, owner, `/api/packs/${packId}/tracks`, "POST", {
        title, artistId, uploadId: await uploadAudio(context.baseUrl, owner), tags: ["Garage"], durationSeconds: 12, requestId: randomUUID(),
      });
      assert.equal(response.status, 201);
      return (await response.json()).dub.id;
    }
    const dubPack = await createPack("dub");
    const dubId = await addTrack(dubPack, "Full release");
    assert.equal((await api(context.baseUrl, owner, `/api/packs/${dubPack}/publish`, "POST", {})).status, 200);
    assert.equal((await api(context.baseUrl, owner, `/api/packs/${dubPack}`, "PATCH", { kind: "stems-presets" })).status, 400);
    const samplePack = await createPack("stems-presets", "private");
    assert.equal((await api(context.baseUrl, owner, `/api/packs/${samplePack}`, "PATCH", { distribution: "alist" })).status, 400);
    assert.equal((await api(context.baseUrl, owner, `/api/packs/${samplePack}`, "PATCH", { dubIds: [dubId] })).status, 409);
    const overlappingId = await addTrack(samplePack, "Sample texture");
    assert.equal((await snapshot(recipient)).dubs.some((dub) => dub.id === overlappingId), false, "Draft files remain private");
    assert.equal((await api(context.baseUrl, owner, `/api/packs/${samplePack}/publish`, "POST", {})).status, 200);
    const search = async (cookie, kind, query = "") => {
      const response = await api(context.baseUrl, cookie, `/api/dubs/search?distribution=feed&distributionType=worldwide&distributionType=private&mediaKind=${kind}&q=${encodeURIComponent(query)}`);
      assert.equal(response.status, 200);
      return (await response.json()).dubs;
    };
    assert.deepEqual((await search(owner, "stems-presets")).map((dub) => dub.id), [overlappingId]);
    assert.deepEqual((await search(owner, "dub")).map((dub) => dub.id), [dubId]);
    assert.deepEqual((await search(owner, "stems-presets", "stems/presets vault release")).map((dub) => dub.id), [overlappingId]);
    assert.deepEqual((await search(owner, "dub", "stems/presets vault release")).map((dub) => dub.id), []);
    assert.equal((await snapshot(recipient)).dubs.some((dub) => dub.id === overlappingId), false);
    assert.equal((await api(context.baseUrl, null, `/api/public/dubs/${overlappingId}`)).status, 404);
    assert.equal((await api(context.baseUrl, owner, "/api/dubs/search?mediaKind=other")).status, 400);
    const privatePack = await createPack("stems-presets", "private");
    const privateId = await addTrack(privatePack, "Private texture");
    assert.equal((await api(context.baseUrl, owner, `/api/packs/${privatePack}/publish`, "POST", {})).status, 200);
    assert.equal((await search(recipient, "stems-presets")).some((dub) => dub.id === privateId), false);
    const privateSearch = await api(context.baseUrl, owner, "/api/dubs/search?distribution=feed&distributionType=private&mediaKind=sample");
    assert.deepEqual(new Set((await privateSearch.json()).dubs.map((dub) => dub.id)), new Set([privateId, overlappingId]));
    assert.equal((await api(context.baseUrl, owner, `/api/packs/${samplePack}`, "PATCH", { kind: "dub" })).status, 409);
    const vocalPack = await createPack("vocal", "private");
    assert.equal((await api(context.baseUrl, owner, `/api/packs/${vocalPack}`, "PATCH", { dubIds: [overlappingId] })).status, 409);
    assert.equal((await api(context.baseUrl, owner, `/api/packs/${vocalPack}`, "PATCH", { dubIds: [dubId] })).status, 409);
    assert.deepEqual((await (await api(context.baseUrl, owner, `/api/packs/${vocalPack}`)).json()).pack.items, [], "Rejected membership leaves the draft unchanged");
    assert.equal((await api(context.baseUrl, owner, `/api/packs/${dubPack}`, "PATCH", { dubIds: [dubId, overlappingId] })).status, 409);
    const vocalId = await addTrack(vocalPack, "Voice");
    assert.equal((await api(context.baseUrl, owner, `/api/packs/${vocalPack}/publish`, "POST", {})).status, 200);
    assert.equal((await api(context.baseUrl, owner, `/api/packs/${dubPack}`, "PATCH", { dubIds: [dubId, vocalId] })).status, 409);
    assert.equal((await api(context.baseUrl, owner, `/api/packs/${samplePack}`, "PATCH", { dubIds: [overlappingId, vocalId] })).status, 200);
    const changeDubType = await api(context.baseUrl, owner, `/api/dubs/${dubId}`, "PATCH", {
      title: "Full release", artistId, mediaKind: "vocal", tags: ["Garage"], durationSeconds: 12,
    });
    assert.equal(changeDubType.status, 409, "Individual type edits cannot invalidate a published Dub Pack");
    assert.equal((await snapshot(owner)).dubs.find((item) => item.id === dubId).mediaKind, "dub");
    assert.equal((await api(context.baseUrl, owner, `/api/packs/${samplePack}`, "DELETE")).status, 200);
    assert.equal((await snapshot(owner)).dubs.find((dub) => dub.id === overlappingId).mediaKind, "dub", "Deleting the final sample membership retains a standalone dub");
  } finally {
    await context.close();
    rmSync(context.directory, { recursive: true, force: true });
  }
});

test("packs publish, authorize members, retain independent dub grants and stream safe archives", async () => {
  const context = await startServer();
  try {
    const ownerCookie = await login(context.baseUrl, "meladee", "meladee");
    const recipientCookie = await register(context.baseUrl, `pack-friend-${randomUUID().slice(0, 8)}`);
    const ownerSnapshot = await (await api(context.baseUrl, ownerCookie, "/api/community")).json();
    const artistId = ownerSnapshot.artists[0].id;
    const buddyResponse = await api(context.baseUrl, ownerCookie, "/api/buddies", "POST", {
      username: (await (await api(context.baseUrl, recipientCookie, "/api/community")).json()).member.username,
    });
    assert.equal(buddyResponse.status, 200);
    const buddyId = (await buddyResponse.json()).buddies[0].id;

    const createdResponse = await api(context.baseUrl, ownerCookie, "/api/packs", "POST", {
      title: "Night Loops",
      kind: "stems-presets",
      distribution: "private",
    });
    assert.equal(createdResponse.status, 201);
    const created = await createdResponse.json();
    assert.ok(created.pack.canManage);
    assert.equal(created.pack.zipDownloads, 0);
    const packId = created.pack.id;
    const uploadId = await uploadAudio(context.baseUrl, ownerCookie);
    const trackInput = {
      title: "Late Night Loop",
      artistId,
      tags: ["Garage"],
      bpm: 132,
      key: "Am",
      message: "Original loop",
      uploadId,
      durationSeconds: 12,
      requestId: "add-night-loop",
    };
    const trackResponse = await api(context.baseUrl, ownerCookie, `/api/packs/${packId}/tracks`, "POST", trackInput);
    assert.equal(trackResponse.status, 201);
    const added = await trackResponse.json();
    assert.ok(added.pack);
    const dubId = added.dub.id;
    const replay = await api(context.baseUrl, ownerCookie, `/api/packs/${packId}/tracks`, "POST", trackInput);
    assert.equal((await replay.json()).dub.id, dubId);
    assert.equal((await api(context.baseUrl, ownerCookie, "/api/community")).status, 200);
    const ownerTracks = (await (await api(context.baseUrl, ownerCookie, "/api/community")).json()).dubs;
    assert.equal(ownerTracks.some((dub) => dub.id === dubId), false);
    assert.equal((await (await api(context.baseUrl, ownerCookie, "/api/community")).json()).packs.some((pack) => pack.id === packId), false);
    assert.equal((await api(context.baseUrl, null, `/api/public/packs/${packId}`)).status, 404);
    assert.equal((await api(context.baseUrl, recipientCookie, `/api/dubs/${dubId}/audio`)).status, 404);

    const metadataResponse = await api(context.baseUrl, ownerCookie, `/api/packs/${packId}/tracks/${dubId}`, "PATCH", {
      title: "Late Night Loop (Edited)",
      key: "Gm",
    });
    assert.equal(metadataResponse.status, 200);
    assert.equal(metadataResponse.headers.get("content-type").includes("application/json"), true);
    const metadata = await metadataResponse.json();
    assert.equal(metadata.pack.items[0].dub.title, "Late Night Loop (Edited)");
    assert.equal(metadata.pack.items[0].key, "Gm");

    const missingLicence = await api(context.baseUrl, ownerCookie, `/api/packs/${packId}/publish`, "POST", {});
    assert.equal(missingLicence.status, 400);
    const artworkUploadId = await uploadArtwork(context.baseUrl, ownerCookie);
    const edit = await api(context.baseUrl, ownerCookie, `/api/packs/${packId}`, "PATCH", {
      licence: "You may use these sounds in original music.",
      artworkUploadId,
    });
    assert.equal(edit.status, 200);
    assert.equal((await api(context.baseUrl, ownerCookie, `/api/uploads/${artworkUploadId}`, "DELETE")).status, 409);
    const publishedResponse = await api(context.baseUrl, ownerCookie, `/api/packs/${packId}/publish`, "POST", {});
    assert.equal(publishedResponse.status, 200);
    const publicOwnerPack = (await publishedResponse.json()).pack;
    assert.equal(publicOwnerPack.status, "published");
    assert.equal(publicOwnerPack.grants.length, 0);
    const artworkResponse = await api(context.baseUrl, ownerCookie, publicOwnerPack.artworkUrl);
    assert.equal(artworkResponse.status, 200);
    const ownerPublishedSnapshot = await (await api(context.baseUrl, ownerCookie, "/api/community")).json();
    assert.ok(ownerPublishedSnapshot.packs.some((pack) => pack.id === packId));
    assert.equal((await (await api(context.baseUrl, recipientCookie, "/api/community")).json()).packs.some((pack) => pack.id === packId), false);
    const packSearchPath = "/api/dubs/search?distribution=feed&distributionType=private&q=Night%20Loops";
    assert.ok((await (await api(context.baseUrl, ownerCookie, packSearchPath)).json()).dubs.some((dub) => dub.id === dubId));
    assert.equal((await (await api(context.baseUrl, recipientCookie, packSearchPath)).json()).dubs.length, 0);

    const shareResponse = await api(context.baseUrl, ownerCookie, `/api/packs/${packId}/share`, "POST", {
      buddyIds: [buddyId],
    });
    assert.equal(shareResponse.status, 200);
    assert.deepEqual((await shareResponse.json()).pack.grants.map((grant) => grant.id), [
      (await (await api(context.baseUrl, recipientCookie, "/api/community")).json()).member.id,
    ]);
    const privateDeepLink = await api(context.baseUrl, recipientCookie, `/api/public/packs/${packId}`);
    assert.equal(privateDeepLink.status, 200);
    assert.equal((await privateDeepLink.json()).pack.canManage, false);
    assert.equal((await api(context.baseUrl, recipientCookie, `/api/packs/${packId}`)).status, 200);
    assert.ok((await (await api(context.baseUrl, recipientCookie, "/api/packs")).json()).packs.some((item) => item.id === packId));
    assert.equal((await api(context.baseUrl, recipientCookie, `/api/dubs/${dubId}/audio`)).status, 200);

    const recipientSnapshot = await (await api(context.baseUrl, recipientCookie, "/api/community")).json();
    assert.ok(recipientSnapshot.packs.some((pack) => pack.id === packId && pack.items[0].dub.id === dubId));
    assert.ok(recipientSnapshot.conversations.some((conversation) =>
      conversation.messages.some((message) => message.packId === packId && message.text.includes(`/#pack?id=${packId}`))));
    const messageResponse = await api(context.baseUrl, ownerCookie, `/api/conversations/${buddyId}/messages`, "POST", {
      text: "Here is an individual copy too.",
      dubId,
    });
    assert.equal(messageResponse.status, 201);

    const downloadResponse = await api(context.baseUrl, recipientCookie, `/api/packs/${packId}/download`, "POST", {});
    assert.equal(downloadResponse.status, 200);
    const archiveUrl = (await downloadResponse.json()).downloadUrl;
    const archiveResponse = await fetch(`${context.baseUrl}${archiveUrl}`, { headers: { cookie: recipientCookie } });
    assert.equal(archiveResponse.status, 200, await archiveResponse.clone().text());
    assert.match(archiveResponse.headers.get("content-type"), /application\/zip/);
    const archive = Buffer.from(await archiveResponse.arrayBuffer());
    assert.equal(archive.readUInt32LE(0), 0x04034b50);
    assert.ok(archive.includes(Buffer.from("LICENCE.txt")));
    assert.ok(archive.includes(Buffer.from("You may use these sounds in original music.")));
    assert.ok(archive.includes(Buffer.from("01 - Late Night Loop (Edited).mp3")));
    const accountedDub = (await (await api(context.baseUrl, ownerCookie, "/api/community")).json()).dubs.find((dub) => dub.id === dubId);
    assert.equal(accountedDub.downloads, 1);
    assert.equal(accountedDub.likes, 1);
    const ownerPack = async () => (await (await api(context.baseUrl, ownerCookie, `/api/packs/${packId}`)).json()).pack;
    assert.equal((await ownerPack()).zipDownloads, 1);
    assert.equal("zipDownloads" in (await (await api(context.baseUrl, recipientCookie, `/api/packs/${packId}`)).json()).pack, false);
    assert.equal((await api(context.baseUrl, recipientCookie, `/api/dubs/${dubId}/download`, "POST", {})).status, 200);
    assert.equal((await ownerPack()).zipDownloads, 1);
    assert.equal((await ownerPack()).items[0].dub.downloads, 2);
    assert.equal((await api(context.baseUrl, recipientCookie, `/api/packs/${packId}/download`, "POST", {})).status, 200);
    assert.equal((await ownerPack()).zipDownloads, 2);
    assert.equal((await ownerPack()).items[0].dub.downloads, 3);
    assert.equal(JSON.parse(readFileSync(join(context.directory, "community.json"), "utf8")).packs.find((pack) => pack.id === packId).zipDownloads, 2);

    const revokePack = await api(context.baseUrl, ownerCookie, `/api/packs/${packId}/grants/${(await (await api(context.baseUrl, recipientCookie, "/api/community")).json()).member.id}`, "DELETE");
    assert.equal(revokePack.status, 200);
    assert.equal((await api(context.baseUrl, recipientCookie, `/api/public/packs/${packId}`)).status, 404);
    assert.equal((await api(context.baseUrl, recipientCookie, `/api/packs/${packId}/download`, "POST", {})).status, 404);
    assert.equal((await ownerPack()).zipDownloads, 2);
    assert.equal((await (await api(context.baseUrl, recipientCookie, "/api/community")).json()).packs.some((pack) => pack.id === packId), false);
    assert.equal((await (await api(context.baseUrl, recipientCookie, packSearchPath)).json()).dubs.length, 0);
    assert.equal((await api(context.baseUrl, recipientCookie, `/api/dubs/${dubId}/audio`)).status, 200);
    const revokeDub = await api(context.baseUrl, ownerCookie, `/api/dubs/${dubId}/grants/${(await (await api(context.baseUrl, recipientCookie, "/api/community")).json()).member.id}`, "DELETE");
    assert.equal(revokeDub.status, 200);
    assert.equal((await api(context.baseUrl, recipientCookie, `/api/dubs/${dubId}/audio`)).status, 404);

    const anonymousPublic = await api(context.baseUrl, null, `/api/public/packs/${packId}`);
    assert.equal(anonymousPublic.status, 404);
  } finally {
    await context.close();
    rmSync(context.directory, { recursive: true, force: true });
  }
});

test("ZIP downloads count once per request independently of member count for all three pack types", async () => {
  const context = await startServer();
  try {
    const owner = await login(context.baseUrl, "meladee", "meladee");
    const recipient = await register(context.baseUrl, `zip-count-${randomUUID().slice(0, 8)}`);
    const snapshot = await (await api(context.baseUrl, owner, "/api/community")).json();
    for (const kind of ["dub", "stems-presets", "vocal"]) {
      const { pack } = await (await api(context.baseUrl, owner, "/api/packs", "POST", {
        title: `ZIP ${kind}`, kind, distribution: kind === "stems-presets" ? "private" : "worldwide", licence: "Original productions.",
      })).json();
      assert.equal((await api(context.baseUrl, owner, `/api/packs/${pack.id}/download`, "POST", {})).status, 404);
      for (const title of ["First", "Second"]) {
        assert.equal((await api(context.baseUrl, owner, `/api/packs/${pack.id}/tracks`, "POST", {
          title, artistId: snapshot.artists[0].id, uploadId: await uploadAudio(context.baseUrl, owner), durationSeconds: 12,
        })).status, 201);
      }
      assert.equal((await api(context.baseUrl, owner, `/api/packs/${pack.id}/publish`, "POST", {})).status, 200);
      if (kind === "stems-presets") {
        assert.equal((await api(context.baseUrl, recipient, `/api/packs/${pack.id}/download`, "POST", {})).status, 404);
        const viewer = await (await api(context.baseUrl, recipient, "/api/community")).json();
        const friend = await (await api(context.baseUrl, owner, "/api/buddies", "POST", { username: viewer.member.username })).json();
        assert.equal((await api(context.baseUrl, owner, `/api/packs/${pack.id}/share`, "POST", { buddyIds: [friend.buddies[0].id] })).status, 200);
      }
      for (let count = 1; count <= 2; count++) {
        assert.equal((await api(context.baseUrl, recipient, `/api/packs/${pack.id}/download`, "POST", {})).status, 200);
        const counted = (await (await api(context.baseUrl, owner, `/api/packs/${pack.id}`)).json()).pack;
        assert.equal(counted.zipDownloads, count);
        assert.deepEqual(counted.items.map(({ dub }) => dub.downloads), [count, count]);
        const guest = await api(context.baseUrl, null, `/api/public/packs/${pack.id}`);
        if (kind === "stems-presets") assert.equal(guest.status, 404);
        else assert.equal("zipDownloads" in (await guest.json()).pack, false);
      }
      assert.equal(initializeData(join(context.directory, "community.json"), join(context.directory, "audio"))
        .packs.find((item) => item.id === pack.id).zipDownloads, 2);
    }
  } finally {
    await context.close();
    rmSync(context.directory, { recursive: true, force: true });
  }
});

test("deleting an unpublished pack keeps its new tracks private", async () => {
  const context = await startServer();
  try {
    const cookie = await login(context.baseUrl, "meladee", "meladee");
    const profile = await (await api(context.baseUrl, cookie, "/api/community")).json();
    const pack = (await (await api(context.baseUrl, cookie, "/api/packs", "POST", {
      title: "Discarded draft",
      distribution: "worldwide",
    })).json()).pack;
    const uploadId = await uploadAudio(context.baseUrl, cookie);
    const added = await (await api(context.baseUrl, cookie, `/api/packs/${pack.id}/tracks`, "POST", {
      title: "Private until publish",
      artistId: profile.artists[0].id,
      uploadId,
      durationSeconds: 4,
    })).json();
    const dubId = added.dub.id;
    assert.equal((await api(context.baseUrl, null, `/api/public/dubs/${dubId}`)).status, 404);
    assert.equal((await api(context.baseUrl, cookie, `/api/packs/${pack.id}`, "DELETE")).status, 200);
    assert.equal((await api(context.baseUrl, null, `/api/public/dubs/${dubId}`)).status, 404);
    const packList = await (await api(context.baseUrl, cookie, "/api/packs")).json();
    assert.equal(packList.packs.some((item) => item.id === pack.id), false);
  } finally {
    await context.close();
    rmSync(context.directory, { recursive: true, force: true });
  }
});

test("worldwide pack deep links expose guest-clipped tracks and public pack artwork", async () => {
  const context = await startServer();
  try {
    const cookie = await login(context.baseUrl, "meladee", "meladee");
    const profile = await (await api(context.baseUrl, cookie, "/api/community")).json();
    const pack = (await (await api(context.baseUrl, cookie, "/api/packs", "POST", {
      title: "Worldwide Dub Pack",
      distribution: "worldwide",
    })).json()).pack;
    const uploadId = await uploadAudio(context.baseUrl, cookie);
    await api(context.baseUrl, cookie, `/api/packs/${pack.id}/tracks`, "POST", {
      title: "Long Dub",
      artistId: profile.artists[0].id,
      uploadId,
      durationSeconds: 240,
    });
    const artworkUploadId = await uploadArtwork(context.baseUrl, cookie);
    await api(context.baseUrl, cookie, `/api/packs/${pack.id}`, "PATCH", { artworkUploadId });
    const published = await api(context.baseUrl, cookie, `/api/packs/${pack.id}/publish`, "POST", {});
    assert.equal(published.status, 200);
    const result = await api(context.baseUrl, null, `/api/public/packs/${pack.id}`);
    assert.equal(result.status, 200);
    const body = await result.json();
    assert.equal(body.authenticated, false);
    assert.equal(body.pack.items[0].dub.duration, "00:30");
    assert.match(body.pack.items[0].dub.audioUrl, /^\/api\/public\/dubs\//);
    assert.equal((await api(context.baseUrl, null, body.pack.artworkUrl)).status, 200);
  } finally {
    await context.close();
    rmSync(context.directory, { recursive: true, force: true });
  }
});

test("empty drafts fail save validation and empty published packs stay out of the community snapshot", async () => {
  const context = await startServer({ seed(data) {
    const owner = data.users.find((user) => user.username === "meladee");
    const base = { kind: "dub", aListPublic: false, licence: "", ownerId: owner.id, dubIds: [], presetIds: [], keys: {}, grants: [], zipDownloads: 0, createdAt: "2026-11-10T00:00:00.000Z", updatedAt: "2026-11-10T00:00:00.000Z" };
    data.packs.push(
      { ...base, id: "empty-published", title: "Empty published", status: "published", distribution: "worldwide" },
      { ...base, id: "blank-draft", title: "", status: "draft", distribution: "private" },
    );
  } });
  try {
    const owner = await login(context.baseUrl, "meladee", "meladee");
    const snapshot = await (await api(context.baseUrl, owner, "/api/community")).json();
    assert.equal(snapshot.packs.some((pack) => pack.id === "empty-published"), false);
    const emptySave = await api(context.baseUrl, owner, "/api/packs/blank-draft", "PATCH", { title: "   ", dubIds: [] });
    assert.equal(emptySave.status, 400);
    assert.match((await emptySave.json()).error, /Empty drafts cannot be saved/);
    const blankTitle = await api(context.baseUrl, owner, "/api/packs/blank-draft", "PATCH", { title: "" });
    assert.equal(blankTitle.status, 400);
    const titled = await api(context.baseUrl, owner, "/api/packs/blank-draft", "PATCH", { title: "Named draft", dubIds: [] });
    assert.equal(titled.status, 200);
    assert.equal((await titled.json()).pack.title, "Named draft");
  } finally {
    await context.close();
    rmSync(context.directory, { recursive: true, force: true });
  }
});
