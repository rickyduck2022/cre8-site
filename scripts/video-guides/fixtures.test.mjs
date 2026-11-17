import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createApiServer } from "../../apps/api/src/server.mjs";
import { createGuideMailbox, prepareGuideFixture } from "./fixtures.mjs";

test("isolated guide fixtures verify artists through mail and keep listeners as members", async (t) => {
  const directory = mkdtempSync(join(tmpdir(), "cre8-guide-account-"));
  const previousAdmins = process.env.ADMIN_USERNAMES;
  process.env.ADMIN_USERNAMES = "guideadmin";
  const mailbox = createGuideMailbox();
  const server = createApiServer({
    dataPath: join(directory, "community.json"), mediaDirectory: join(directory, "audio"),
    accountEmail: mailbox, adminSeed: {}, pushService: null,
  });
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    rmSync(directory, { recursive: true, force: true });
    if (previousAdmins === undefined) delete process.env.ADMIN_USERNAMES;
    else process.env.ADMIN_USERNAMES = previousAdmins;
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const audio = join(directory, "synthetic.wav");
  const wave = Buffer.alloc(44 + 100 * 8000 * 2);
  wave.write("RIFF"); wave.writeUInt32LE(wave.length - 8, 4); wave.write("WAVEfmt ", 8);
  wave.writeUInt32LE(16, 16); wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22);
  wave.writeUInt32LE(8000, 24); wave.writeUInt32LE(16000, 28);
  wave.writeUInt16LE(2, 32); wave.writeUInt16LE(16, 34); wave.write("data", 36);
  wave.writeUInt32LE(wave.length - 44, 40);
  writeFileSync(audio, wave);
  let cookies;
  const password = "synthetic-guide-password";
  await prepareGuideFixture({ addCookies: async (value) => { cookies = value; } },
    origin, { fixture: "received" }, { demoPassword: password }, { audio }, mailbox);
  const recipient = await (await fetch(origin + "/api/community", {
    headers: { cookie: `${cookies[0].name}=${cookies[0].value}` },
  })).json();
  assert.equal(recipient.member.username, "demorecipient");
  assert.equal(recipient.account.emailVerified, true);
  assert.equal(recipient.account.isArtist, false);
  assert.equal(recipient.account.canUpload, false);
  assert.ok(recipient.sharedPackIds.length > 0);
  const login = await fetch(origin + "/api/login", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "demoartist", password }),
  });
  assert.equal(login.status, 200);
  const artist = await (await fetch(origin + "/api/community", {
    headers: { cookie: login.headers.get("set-cookie").split(";")[0] },
  })).json();
  assert.equal(artist.account.canUpload, true);
  assert.equal(artist.packs.length, 5);
  assert.ok(artist.packs.every((pack) => pack.status === "published"));
});
