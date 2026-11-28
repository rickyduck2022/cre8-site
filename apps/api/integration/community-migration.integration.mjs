import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { test } from "node:test";
import { createCommunityPostgres, readCommunityDatabaseConfig, readCommunityMigration } from "../src/communityPostgres.mjs";
import { createPostgresApiServer, createSeedState } from "../src/server.mjs";

const config = readCommunityDatabaseConfig();
if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(config.connectionString).hostname)
  || !config.name.startsWith("cre8_community_test_")) {
  throw new Error("Migration tests destroy their schema: require a disposable loopback cre8_community_test_* database.");
}
const acknowledgement = "existing-records-backup-verified";

async function fixture(storage, version = 7, initialized = false) {
  const migration = await readCommunityMigration();
  await storage.pool.query("DROP SCHEMA IF EXISTS cre8_community CASCADE");
  await storage.pool.query(migration.sql);
  const checksums = new Map([[7, migration.previousChecksum], [8, migration.groupChecksum],
    [9, migration.accountChecksum], [10, migration.audienceChecksum], [11, migration.privateSamplesChecksum], [12, migration.checksum]]);
  // Empty metadata permits the historical v8 constraint before fixture insertion.
  if (version >= 8) await storage.pool.query(migration.upgrade);
  if (version >= 9) await storage.pool.query(migration.accountUpgrade);
  if (version >= 10) await storage.pool.query(migration.audienceUpgrade);
  if (version >= 11) await storage.pool.query(migration.samplesUpgrade);
  if (version >= 12) await storage.pool.query(migration.stemsUpgrade);
  await storage.pool.query("INSERT INTO cre8_community.metadata(data_schema, migration_checksum, initialized) VALUES ($1, $2, $3)",
    [version, checksums.get(version), initialized]);
  const state = createSeedState();
  const [owner, friend] = state.users;
  for (let index = 0; index < 8; index++) state.dubs.push({
    id: `fixture-${index}`, title: `Kept release ${index}`, uploaderId: owner.id, artistId: state.artists[0].id,
    mediaKind: index === 1 ? "vocal" : "dub", distribution: version >= 11 && index === 0 ? "private" : "worldwide",
    audioSource: "upload", storedAudioName: "kept.wav", uploadedAt: "2026-01-01T00:00:00.000Z",
  });
  state.packs.push(
    { id: "stems", title: "Kept stems", ownerId: owner.id, kind: version >= 12 ? "stems-presets" : "sample",
      status: "published", distribution: version >= 11 ? "private" : "worldwide", dubIds: ["fixture-0", "fixture-1"], grants: [{ userId: friend.id }] },
    { id: "vocals", title: "Kept vocals", ownerId: owner.id, kind: "vocal",
      status: "published", distribution: "worldwide", dubIds: ["fixture-1"], grants: [] },
  );
  state.friendships.push(
    { id: "friend-one", ownerId: owner.id, friendUserId: friend.id },
    { id: "friend-two", ownerId: friend.id, friendUserId: owner.id },
  );
  if (version < 9) for (const user of state.users) {
    delete user.credentialVersion;
    delete user.isArtist;
    delete user.legacyUploadAccess;
  }
  for (const [collection, records] of Object.entries(state)) {
    if (!Array.isArray(records)) continue;
    for (const [position, payload] of records.entries()) {
      await storage.pool.query("INSERT INTO cre8_community.records(collection, position, payload) VALUES ($1, $2, $3)", [collection, position, payload]);
    }
  }
  const token = "a".repeat(64);
  if (version < 9) {
    await storage.pool.query("INSERT INTO cre8_community.sessions(token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 day')", [token, owner.id]);
  } else {
    await storage.pool.query("INSERT INTO cre8_community.sessions(token_hash, user_id, expires_at, credential_version) VALUES ($1, $2, now() + interval '1 day', 0)", [token, owner.id]);
  }
  return state;
}

async function withStorage(t) {
  const storage = createCommunityPostgres(config);
  t.after(() => storage.close());
  return storage;
}

async function snapshot(storage) {
  return {
    metadata: (await storage.pool.query("SELECT * FROM cre8_community.metadata")).rows,
    records: (await storage.pool.query("SELECT * FROM cre8_community.records ORDER BY collection, position")).rows,
    sessions: (await storage.pool.query("SELECT * FROM cre8_community.sessions ORDER BY token_hash")).rows,
  };
}

async function startProduction(t, image) {
  const directory = await mkdtemp(join(tmpdir(), "cre8-pg-startup-"));
  await mkdir(join(directory, "audio"));
  const reservation = createServer();
  reservation.listen(0, "127.0.0.1");
  await once(reservation, "listening");
  const port = reservation.address().port;
  await new Promise((resolve) => reservation.close(resolve));
  const name = `cre8-startup-${randomUUID()}`;
  const env = { ...process.env, NODE_ENV: "production", PORT: String(port), API_HOST: "0.0.0.0",
    COMMUNITY_STORAGE: "postgres", COMMUNITY_DATABASE_NAME: config.name, COMMUNITY_DATABASE_URL: config.connectionString,
    COMMUNITY_MEDIA_DIRECTORY: join(directory, "audio") };
  delete env.ADMIN_SEED_USERNAME;
  delete env.ADMIN_SEED_PASSWORD;
  const child = image
    ? spawn("docker", ["run", "--rm", "--name", name, "--network", "host", "-v", `${directory}:/var/data`,
      "-e", "PORT", "-e", "COMMUNITY_STORAGE", "-e", "COMMUNITY_DATABASE_NAME", "-e", "COMMUNITY_DATABASE_URL", image], { env })
    : spawn(process.execPath, ["apps/api/src/server.mjs"], { env });
  let output = "";
  let closed = false;
  child.once("close", () => { closed = true; });
  const stop = async () => {
    try {
      if (!closed) {
        const completion = once(child, "close");
        if (image) {
          const result = spawnSync("docker", ["stop", "--time", "5", name], { encoding: "utf8", timeout: 15000 });
          assert.equal(result.status, 0, result.stderr);
        } else child.kill("SIGTERM");
        await completion;
      }
    } finally { await rm(directory, { recursive: true, force: true }); }
  };
  t.after(stop);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Production startup timed out: ${output}`)), 20000);
    const finish = (error) => { clearTimeout(timer); error ? reject(error) : resolve(); };
    child.once("error", finish);
    child.once("close", (code) => finish(new Error(`Production startup exited ${code}: ${output}`)));
    child.stdout.on("data", (bytes) => {
      output += bytes.toString();
      if (output.includes(`cre8 server listening on http://0.0.0.0:${port}`)) finish();
    });
    child.stderr.on("data", (bytes) => { output += bytes.toString(); });
  });
  const base = `http://127.0.0.1:${port}`;
  assert.equal((await fetch(`${base}/api/health`)).status, 200);
  const login = await fetch(`${base}/api/login`, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "meladee", password: "meladee" }) });
  assert.equal(login.status, 200);
  assert.match(login.headers.get("set-cookie"), /;\s*Secure/);
  await login.arrayBuffer();
  return stop;
}

test("recognized legacy schemas adopt 16 records without losing identities, grants or sessions", async (t) => {
  const storage = await withStorage(t);
  for (const version of [7, 8, 9, 10, 11]) await t.test(`v${version} to v12`, async () => {
    const original = await fixture(storage, version);
    const result = await storage.adoptExisting(acknowledgement);
    assert.equal(Object.values(result.counts).reduce((sum, count) => sum + count, 0), 16);
    const status = await storage.check();
    assert.equal(status.data_schema, 12);
    assert.equal(status.initialized, true);
    assert.equal(status.migration_checksum, (await readCommunityMigration()).checksum);
    const updated = await snapshot(storage);
    const users = updated.records.filter((row) => row.collection === "users").map((row) => row.payload);
    assert.deepEqual(users.map(({ id, passwordSalt, passwordHash }) => ({ id, passwordSalt, passwordHash })),
      original.users.map(({ id, passwordSalt, passwordHash }) => ({ id, passwordSalt, passwordHash })));
    const stems = updated.records.find((row) => row.collection === "packs" && row.payload.id === "stems").payload;
    assert.equal(stems.kind, "stems-presets");
    assert.equal(stems.distribution, "private");
    assert.deepEqual(stems.grants, original.packs[0].grants);
    assert.equal(updated.records.find((row) => row.payload.id === "fixture-1").payload.distribution, "worldwide");
    assert.equal(updated.sessions.length, 1);
    assert.equal(updated.sessions[0].token_hash, "a".repeat(64));
    await storage.migrate();
    assert.equal((await storage.adoptExisting(acknowledgement)).alreadyInitialized, true);
    assert.deepEqual(await snapshot(storage), updated);
  });
});

test("initialized v7 upgrades during actual production startup and survives restart", async (t) => {
  const storage = await withStorage(t);
  await fixture(storage, 7, true);
  const stop = await startProduction(t);
  assert.equal((await storage.check()).data_schema, 12);
  await stop();
  await startProduction(t);
});

test("uninitialized databases fail startup until explicit validated adoption", async (t) => {
  const storage = await withStorage(t);
  await fixture(storage);
  await assert.rejects(createPostgresApiServer({ storage, adminSeed: {} }), /missing explicit initialization/);
  assert.equal((await snapshot(storage)).metadata[0].initialized, false);
  await storage.adoptExisting(acknowledgement);
  await startProduction(t);
});

test("unknown checksums, invalid records and empty adoption never initialize a database", async (t) => {
  const storage = await withStorage(t);
  await fixture(storage);
  await storage.pool.query("UPDATE cre8_community.metadata SET migration_checksum = 'unknown'");
  const unknown = await snapshot(storage);
  await assert.rejects(storage.adoptExisting(acknowledgement), /mismatch/);
  await assert.rejects(createPostgresApiServer({ storage, adminSeed: {} }), /mismatch/);
  assert.deepEqual(await snapshot(storage), unknown);
  await fixture(storage);
  await storage.pool.query("UPDATE cre8_community.records SET payload = jsonb_set(payload, '{passwordHash}', '\"invalid\"') WHERE collection='users'");
  const invalid = await snapshot(storage);
  await assert.rejects(storage.adoptExisting(acknowledgement), /existing password hashes/);
  assert.deepEqual(await snapshot(storage), invalid);
  await storage.pool.query("DROP SCHEMA cre8_community CASCADE");
  await storage.migrate();
  await assert.rejects(storage.adoptExisting(acknowledgement), /existing accounts/);
  await assert.rejects(storage.check(), /missing explicit initialization/);
});

test("failed v7 migration rolls back schema, records and checksum", async (t) => {
  const storage = await withStorage(t);
  await fixture(storage, 7, true);
  await storage.pool.query(`CREATE FUNCTION cre8_community.reject_v12() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN IF NEW.data_schema = 12 THEN RAISE EXCEPTION 'fixture migration failure'; END IF; RETURN NEW; END $$;
    CREATE TRIGGER reject_v12 BEFORE UPDATE ON cre8_community.metadata FOR EACH ROW EXECUTE FUNCTION cre8_community.reject_v12()`);
  const original = await snapshot(storage);
  await assert.rejects(storage.migrate(), /fixture migration failure/);
  assert.deepEqual(await snapshot(storage), original);
});

test("built runtime image contains assets and runs production against an adopted legacy database",
  { skip: !process.env.COMMUNITY_TEST_IMAGE }, async (t) => {
    const image = process.env.COMMUNITY_TEST_IMAGE;
    const assets = spawnSync("docker", ["run", "--rm", image, "node", "apps/api/scripts/community-postgres.mjs", "verify-assets"], { encoding: "utf8", timeout: 30000 });
    assert.equal(assets.status, 0, assets.stderr);
    assert.match(assets.stdout, /community-postgres-v12.sql/);
    const storage = await withStorage(t);
    await fixture(storage);
    const adoption = spawnSync("docker", ["run", "--rm", "--network", "host", "-e", "COMMUNITY_STORAGE",
      "-e", "COMMUNITY_DATABASE_NAME", "-e", "COMMUNITY_DATABASE_URL", "-e", "COMMUNITY_ADOPT_ACK",
      image, "node", "apps/api/scripts/community-postgres.mjs", "adopt-existing"], {
      encoding: "utf8", timeout: 30000, env: { ...process.env, COMMUNITY_STORAGE: "postgres",
        COMMUNITY_DATABASE_NAME: config.name, COMMUNITY_DATABASE_URL: config.connectionString, COMMUNITY_ADOPT_ACK: acknowledgement },
    });
    assert.equal(adoption.status, 0, adoption.stderr);
    await startProduction(t, image);
    assert.equal((await storage.check()).initialized, true);
  });
