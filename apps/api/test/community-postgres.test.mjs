import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createCommunityPostgres, readCommunityDatabaseConfig, readCommunityMigration, validateCommunityState } from "../src/communityPostgres.mjs";
import { createSeedState, normalizeCommunityData } from "../src/server.mjs";
import { createHash } from "node:crypto";
import { inspectImport } from "../scripts/community-postgres.mjs";

test("community PostgreSQL configuration never falls back to JSON or permissive TLS", () => {
  const valid = {
    COMMUNITY_STORAGE: "postgres", COMMUNITY_DATABASE_NAME: "cre8_community_test_local",
    COMMUNITY_DATABASE_URL: "postgres://localhost/cre8_community_test_local",
  };
  assert.equal(readCommunityDatabaseConfig(valid).name, valid.COMMUNITY_DATABASE_NAME);
  for (const change of [
    { COMMUNITY_STORAGE: undefined }, { COMMUNITY_STORAGE: "json" },
    { COMMUNITY_DATABASE_NAME: "production" }, { COMMUNITY_DATABASE_URL: "postgres://localhost/community" },
    { COMMUNITY_DATABASE_URL: valid.COMMUNITY_DATABASE_URL + "?options=-csearch_path=public" },
    { COMMUNITY_DATABASE_URL: valid.COMMUNITY_DATABASE_URL + "?sslmode=no-verify" },
    { COMMUNITY_DATABASE_URL: valid.COMMUNITY_DATABASE_URL + "?sslmode=verify-full&sslmode=verify-full" },
    { COMMUNITY_DATABASE_URL: "postgres://remote.example/cre8_community_test_local" },
  ]) assert.throws(() => readCommunityDatabaseConfig({ ...valid, ...change }));
  assert.doesNotThrow(() => readCommunityDatabaseConfig({
    ...valid, COMMUNITY_DATABASE_URL: "postgres://remote.example/cre8_community_test_local?sslmode=verify-full",
  }));
  assert.throws(() => createCommunityPostgres({ connectionString: "postgres://localhost/production", name: valid.COMMUNITY_DATABASE_NAME }));
});

test("community metadata accepts legacy artist preferences and validates new persisted types", () => {
  const state = createSeedState();
  assert.doesNotThrow(() => validateCommunityState(state));
  state.users[0].artistType = "vocalist";
  assert.doesNotThrow(() => validateCommunityState(JSON.parse(JSON.stringify(state))));
  state.users[0].artistType = "other";
  assert.throws(() => validateCommunityState(state), /Invalid stored artist type/);
});

test("community import preserves hashes, source bytes and ordered domain records, and verifies media", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "cre8-community-import-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const mediaDirectory = join(directory, "audio");
  await mkdir(mediaDirectory);
  const source = join(directory, "source.json");
  const state = createSeedState();
  state.uploads.push({ id: "upload-one", userId: state.users[0].id, storedName: "one.wav", type: "audio" });
  await writeFile(join(mediaDirectory, "one.wav"), Buffer.from("synthetic original"));
  await writeFile(source, JSON.stringify(state));
  const before = await readFile(source);
  const inspected = await inspectImport(source, mediaDirectory);
  assert.deepEqual(inspected.initial.users, state.users);
  assert.equal(inspected.media[0].bytes, 18);
  assert.match(inspected.media[0].checksum, /^[a-f0-9]{64}$/);
  assert.deepEqual(await readFile(source), before);
  await rm(join(mediaDirectory, "one.wav"));
  await assert.rejects(inspectImport(source, mediaDirectory), { code: "ENOENT" });
  state.uploads[0].storedName = "..\\outside.wav";
  await writeFile(source, JSON.stringify(state));
  await assert.rejects(inspectImport(source, mediaDirectory), /unsafe media/);
  state.uploads = [];
  state.crates.push({ id: "crate", userId: state.users[0].id, name: "broken", dubIds: ["missing"] });
  assert.throws(() => validateCommunityState(state), /dangling/);
  state.crates = [];
  state.unknownRecords = [];
  assert.throws(() => validateCommunityState(state), /exact supported/);
});

test("community migration upgrades recognized v7–v11 checksums and rolls back unknown schemas", async () => {
  const original = (await readFile(new URL("../src/community-postgres.sql", import.meta.url), "utf8")).replace(/\r\n?/g, "\n");
  const groups = (await readFile(new URL("../src/community-postgres-v8.sql", import.meta.url), "utf8")).replace(/\r\n?/g, "\n");
  const accounts = (await readFile(new URL("../src/community-postgres-v9.sql", import.meta.url), "utf8")).replace(/\r\n?/g, "\n");
  const audience = (await readFile(new URL("../src/community-postgres-v10.sql", import.meta.url), "utf8")).replace(/\r\n?/g, "\n");
  const privacy = await Promise.all(["community-postgres-v11.sql", "privateSamplesMigration.mjs"].map(async (name) =>
    (await readFile(new URL(`../src/${name}`, import.meta.url), "utf8")).replace(/\r\n?/g, "\n")));
  for (const [version, known] of [[7, true], [8, true], [9, true], [10, true], [11, true], [7, false], [8, false], [9, false], [10, false], [11, false]]) {
    const previousChecksum = createHash("sha256").update(original + (version >= 8 ? groups : "") + (version >= 9 ? accounts : "") + (version >= 10 ? audience : "") + (version >= 11 ? privacy.join("") : "")).digest("hex");
    const storage = createCommunityPostgres({ name: "cre8_community_test_migration", connectionString: "postgres://localhost/cre8_community_test_migration" });
    const queries = [];
    let storedVersion = version;
    let storedChecksum = known ? previousChecksum : "unrecognized";
    storage.pool.connect = async () => ({
      query: async (sql, values) => {
        queries.push({ sql, values });
        for (const statement of sql.split(";")) {
          const update = statement.match(/UPDATE cre8_community\.metadata SET data_schema = (\d+)/);
          if (update) storedVersion = Number(update[1]);
          const constraint = statement.match(/ADD CONSTRAINT metadata_data_schema_check CHECK \(data_schema = (\d+)\)/);
          if (constraint && storedVersion !== Number(constraint[1])) throw new Error("Existing metadata violates the new schema constraint.");
        }
        if (sql.includes("to_regnamespace")) return { rows: [{ namespace: "cre8_community" }] };
        if (sql.startsWith("UPDATE cre8_community.metadata SET migration_checksum")) storedChecksum = values[0];
        if (sql.startsWith("SELECT * FROM cre8_community.metadata")) return { rows: [{ data_schema: storedVersion, migration_checksum: storedChecksum, initialized: true }] };
        if (sql.startsWith("SELECT collection, position, payload")) return { rows: [
          { collection: "packs", position: 0, payload: { kind: "sample", status: "published", distribution: version === 11 ? "private" : "worldwide", dubIds: ["stem", "vocal"], grants: [{ userId: "friend" }] } },
          { collection: "dubs", position: 0, payload: { id: "stem", distribution: version === 11 ? "private" : "worldwide" } },
          { collection: "dubs", position: 1, payload: { id: "vocal", mediaKind: "vocal", distribution: "worldwide" } },
        ] };
        return { rows: [] };
      },
      release() {},
    });

    test("v9 public A-List migration preserves identities and approvals and cannot be reimported as public", () => {
      const data = createSeedState();
      data.schemaVersion = 9;
      const artist = data.artists[0];
      data.users[0].aListApproved = true;
      const users = structuredClone(data.users);
      data.dubs.push({
        id: "exclusive", title: "Kept release", artistId: artist.id, uploaderId: artist.userId,
        distribution: "alist", aListPublic: true, storedAudioName: "kept.wav", audioSource: "upload",
        draftAudience: { distribution: "alist", aListPublic: true },
      });
      data.packs.push({
        id: "kept-pack", ownerId: artist.userId, distribution: "alist", aListPublic: true,
        dubIds: ["exclusive"], grants: [], licence: "Keep these terms", zipDownloads: 3,
      });
      const migrated = normalizeCommunityData(data);
      assert.equal(migrated.schemaVersion, 12);
      assert.deepEqual(migrated.users, users);
      assert.equal(migrated.dubs[0].storedAudioName, "kept.wav");
      assert.equal(migrated.dubs[0].aListPublic, false);
      assert.equal(migrated.dubs[0].draftAudience.aListPublic, false);
      assert.deepEqual(migrated.packs[0], {
        id: "kept-pack", ownerId: artist.userId, distribution: "alist", aListPublic: false,
        dubIds: ["exclusive"], grants: [], licence: "Keep these terms", zipDownloads: 3,
      });
      assert.doesNotThrow(() => validateCommunityState(migrated));
      migrated.dubs[0].aListPublic = true;
      assert.throws(() => validateCommunityState(migrated), /must be exclusive/);
      assert.throws(() => normalizeCommunityData(migrated), /must be exclusive/);
    });
    try {
      if (known) {
        await storage.migrate();
        assert.equal(queries.some(({ sql }) => sql.includes("ADD CONSTRAINT records_collection_check") && sql.includes("groupConversations")), version < 9);
        assert.equal(storedVersion, 12);
        assert.equal(queries.some(({ sql }) => sql.includes("jsonb_set(payload, '{aListPublic}', 'false'::jsonb)")), version < 10);
        const changes = queries.filter(({ sql }) => sql.startsWith("UPDATE cre8_community.records SET payload = $3"));
        assert.deepEqual(changes.map(({ values }) => [values[0], JSON.parse(values[2]).distribution]), version === 11 ? [["packs", "private"]] : [["packs", "private"], ["dubs", "private"]]);
        assert.equal(JSON.parse(changes[0].values[2]).kind, "stems-presets");
        assert.deepEqual(JSON.parse(changes[0].values[2]).grants, [{ userId: "friend" }]);
        assert.equal(queries.at(-1).sql, "COMMIT");
        assert.equal(queries.some(({ sql }) => /DELETE|TRUNCATE/.test(sql)), false);
      } else {
        await assert.rejects(storage.migrate(), /mismatch/);
        assert.equal(queries.at(-1).sql, "ROLLBACK");
        assert.equal(queries.some(({ sql }) => sql.includes("ALTER TABLE")), false);
      }
    } finally { await storage.close(); }
  }
});

test("migration refuses to commit if its final metadata still has the legacy checksum", async () => {
  const migration = await readCommunityMigration();
  const storage = createCommunityPostgres({ name: "cre8_community_test_final", connectionString: "postgres://localhost/cre8_community_test_final" });
  const queries = [];
  storage.pool.connect = async () => ({
    async query(sql) {
      queries.push(sql);
      if (sql.includes("to_regnamespace")) return { rows: [{ namespace: "cre8_community" }] };
      if (sql.startsWith("SELECT * FROM cre8_community.metadata")) return { rows: [{
        data_schema: 11, migration_checksum: migration.privateSamplesChecksum, initialized: true,
      }] };
      return { rows: [] };
    },
    release() {},
  });
  try {
    await assert.rejects(storage.migrate(), /mismatch/);
    assert.equal(queries.at(-1), "ROLLBACK");
    assert.equal(queries.includes("COMMIT"), false);
  } finally { await storage.close(); }
});

test("existing community adoption validates before initialization and is repeatable without rewriting records", async () => {
  const { checksum } = await readCommunityMigration();
  for (const invalid of [false, true]) {
    const initial = createSeedState();
    if (invalid) initial.users[0].passwordHash = "invalid";
    const storage = createCommunityPostgres({ name: "cre8_community_test_adopt", connectionString: "postgres://localhost/cre8_community_test_adopt" });
    const queries = [];
    let initialized = false;
    storage.pool.connect = async () => ({
      async query(sql) {
        queries.push(sql);
        if (sql.includes("to_regnamespace")) return { rows: [{ namespace: "cre8_community" }] };
        if (sql.startsWith("SELECT * FROM cre8_community.metadata")) return { rows: [{
          data_schema: 12, migration_checksum: checksum, initialized, revision: "0",
        }] };
        if (sql.startsWith("SELECT collection, payload")) return { rows: Object.entries(initial)
          .filter(([, value]) => Array.isArray(value)).flatMap(([collection, records]) => records.map((payload) => ({ collection, payload }))) };
        if (sql.startsWith("UPDATE cre8_community.metadata SET initialized")) initialized = true;
        return { rows: [] };
      },
      release() {},
    });
    try {
      if (invalid) {
        await assert.rejects(storage.adoptExisting("existing-records-backup-verified"), /existing password hashes/);
        assert.equal(initialized, false);
        assert.equal(queries.at(-1), "ROLLBACK");
      } else {
        assert.equal((await storage.adoptExisting("existing-records-backup-verified")).alreadyInitialized, false);
        assert.equal((await storage.adoptExisting("existing-records-backup-verified")).alreadyInitialized, true);
        assert.equal((await storage.check()).initialized, true);
        assert.equal(queries.filter((sql) => sql.startsWith("UPDATE cre8_community.metadata SET initialized")).length, 1);
      }
      assert.equal(queries.some((sql) => /INSERT|DELETE|TRUNCATE/.test(sql)), false);
    } finally { await storage.close(); }
  }
});

test("adoption requires acknowledgement before connecting even in production", async () => {
  const storage = createCommunityPostgres({ name: "cre8_community_test_adopt", connectionString: "postgres://localhost/cre8_community_test_adopt" });
  storage.pool.connect = async () => { assert.fail("Must not connect without acknowledgement."); };
  try { await assert.rejects(storage.adoptExisting(), /COMMUNITY_ADOPT_ACK/); }
  finally { await storage.close(); }
  const result = spawnSync(process.execPath, [fileURLToPath(new URL("../scripts/community-postgres.mjs", import.meta.url)), "adopt-existing"], {
    encoding: "utf8", timeout: 5000,
    env: { ...process.env, NODE_ENV: "production", COMMUNITY_ADOPT_ACK: "", COMMUNITY_DATABASE_URL: "postgres://unreachable.invalid/test" },
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /COMMUNITY_ADOPT_ACK/);
  assert.doesNotMatch(result.stderr, /ENOTFOUND|ECONNREFUSED/);
});

test("synthetic community seed refuses production and remote databases before connecting", () => {
  for (const [mode, host] of [["production", "localhost"], ["test", "remote.invalid"]]) {
    const result = spawnSync(process.execPath, [fileURLToPath(new URL("../scripts/community-postgres.mjs", import.meta.url)), "seed-synthetic"], {
      encoding: "utf8", timeout: 5000,
      env: {
        ...process.env, NODE_ENV: mode, COMMUNITY_STORAGE: "postgres",
        COMMUNITY_DATABASE_NAME: "cre8_community_test_seed",
        COMMUNITY_DATABASE_URL: `postgres://${host}/cre8_community_test_seed?sslmode=verify-full`,
        COMMUNITY_SYNTHETIC_ACK: "disposable-local-only",
      },
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Synthetic accounts are local-only/);
    assert.doesNotMatch(result.stderr, /ENOTFOUND|ECONNREFUSED/);
  }
});
