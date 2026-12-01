import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import pg from "pg";
import { commitContext } from "./commitEffects.mjs";
import { migratePrivateSamples } from "./privateSamplesMigration.mjs";
import { migrateStemsPresets } from "./stemsPresetsMigration.mjs";
import { accountArtistType } from "./accountEmail.mjs";

export const communityCollections = [
  "users", "artists", "dubs", "friendships", "conversations", "likes",
  "downloads", "crates", "uploads", "dubGrants", "aListApplications",
  "aListAccessDecisions", "notifications", "dubShares", "pushSubscriptions", "packs", "groupConversations", "accountMail",
];
const hashToken = (token) => createHash("sha256").update(token).digest("hex");

export function readCommunityDatabaseConfig(env = process.env) {
  if (env.COMMUNITY_STORAGE !== "postgres") throw new Error("Explicit COMMUNITY_STORAGE=postgres is required.");
  const name = env.COMMUNITY_DATABASE_NAME;
  if (!/^cre8_community_[a-z0-9_]{3,32}$/.test(name ?? "")) {
    throw new Error("COMMUNITY_DATABASE_NAME must be cre8_community_<3-32 lowercase letters/digits/underscores>.");
  }
  let url;
  try { url = new URL(env.COMMUNITY_DATABASE_URL); }
  catch { throw new Error("COMMUNITY_DATABASE_URL must identify the dedicated community PostgreSQL database."); }
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname || url.pathname !== `/${name}` || url.hash
    || [...url.searchParams.keys()].some((key) => key !== "sslmode")
    || url.searchParams.getAll("sslmode").length > 1
    || (url.searchParams.has("sslmode") && url.searchParams.get("sslmode") !== "verify-full")
    || (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) && url.searchParams.get("sslmode") !== "verify-full")) {
    throw new Error("Use the explicit dedicated database name, verified remote TLS and no connection overrides.");
  }
  return { connectionString: url.href, name };
}

export function validateCommunityState(data) {
  if (!data || data.schemaVersion !== 12
    || Object.keys(data).some((key) => key !== "schemaVersion" && !communityCollections.includes(key))) {
    throw new Error("Import requires an exact supported version-12 community state.");
  }
  for (const key of communityCollections) {
    if (!Array.isArray(data[key]) || data[key].some((item) => !item || typeof item !== "object" || Array.isArray(item))) {
      throw new Error(`Invalid community collection: ${key}.`);
    }
  }
  const users = new Set(data.users.map((user) => user.id));
  const dubs = new Set(data.dubs.map((dub) => dub.id));
  const artists = new Set(data.artists.map((artist) => artist.id));
  const uploadIds = new Set(data.uploads.map((upload) => upload.id));
  const packs = new Set(data.packs.map((pack) => pack.id));
  const requireReference = (set, id) => {
    if (typeof id !== "string" || !set.has(id)) throw new Error("Community import contains a dangling domain reference.");
  };
  for (const user of data.users) {
    accountArtistType(user);
    if (typeof user.id !== "string" || !/^[a-z0-9._-]{3,24}$/i.test(user.username ?? "")
      || !/^[a-f0-9]{32}$/i.test(user.passwordSalt ?? "") || !/^[a-f0-9]{128}$/i.test(user.passwordHash ?? "")) {
      throw new Error("Community users require valid identities and existing password hashes.");
    }
    if (typeof user.isArtist !== "boolean" || typeof user.legacyUploadAccess !== "boolean"
      || !Number.isSafeInteger(user.credentialVersion) || user.credentialVersion < 0) {
      throw new Error("Community users require explicit account capabilities and credential versions.");
    }
    if (user.emailVerifiedAt !== undefined && (!user.email || !Number.isFinite(Date.parse(user.emailVerifiedAt)))) {
      throw new Error("Verified accounts require a valid email verification timestamp.");
    }
    for (const field of ["resetChallenge", "verificationChallenge"]) {
      const challenge = user[field];
      if (challenge !== undefined && (!challenge || !/^[a-f0-9]{64}$/.test(challenge.hash ?? "")
        || !Number.isFinite(challenge.expiresAt) || !Number.isSafeInteger(challenge.version)
        || typeof challenge.email !== "string"
        || Object.keys(challenge).some((key) => !["hash", "email", "expiresAt", "version"].includes(key)))) {
        throw new Error("Invalid private account challenge.");
      }
    }
  }
  const emails = new Map();
  for (const user of data.users) for (const field of ["email", "pendingEmail"]) {
    const email = user[field];
    if (email === undefined) continue;
    if (typeof email !== "string" || email !== email.trim().toLowerCase() || email.length > 254
      || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || (emails.has(email) && emails.get(email) !== user.id)) {
      throw new Error("Community account emails must be normalized and unique.");
    }
    emails.set(email, user.id);
  }
  for (const job of data.accountMail) {
    requireReference(users, job.userId);
    if (!["reset", "verification"].includes(job.purpose) || typeof job.email !== "string"
      || !Number.isSafeInteger(job.attempts) || job.attempts < 0 || job.attempts > 3
      || !Number.isFinite(job.nextAttemptAt) || !Number.isFinite(job.createdAt) || !Number.isSafeInteger(job.version)
      || Object.keys(job).some((key) => !["id", "userId", "purpose", "email", "version", "createdAt", "nextAttemptAt", "attempts"].includes(key))) {
      throw new Error("Invalid private account mail request.");
    }
  }
  for (const artist of data.artists) requireReference(users, artist.userId);
  for (const release of [...data.dubs, ...data.packs]) {
    if ((release.distribution === "alist" && release.aListPublic !== undefined && release.aListPublic !== false)
      || (release.draftAudience?.distribution === "alist" && release.draftAudience.aListPublic !== undefined && release.draftAudience.aListPublic !== false)) {
      throw new Error("A-List releases and draft audiences must be exclusive.");
    }
  }
  for (const dub of data.dubs) {
    requireReference(users, dub.uploaderId);
    requireReference(artists, dub.artistId);
    if (dub.audioSource === "upload" && (typeof dub.storedAudioName !== "string" || !dub.storedAudioName)) {
      throw new Error("Uploaded community dubs require an explicit original media reference.");
    }
    if (dub.draftPackId) requireReference(packs, dub.draftPackId);
  }
  for (const friendship of data.friendships) {
    requireReference(users, friendship.ownerId);
    requireReference(users, friendship.friendUserId);
  }
  for (const key of ["likes", "downloads", "dubGrants", "crates", "uploads", "aListApplications", "aListAccessDecisions", "notifications", "pushSubscriptions"]) {
    for (const item of data[key]) {
      requireReference(users, item.userId);
      if (item.dubId) requireReference(dubs, item.dubId);
      for (const id of item.dubIds ?? []) requireReference(dubs, id);
    }
  }
  for (const pack of data.packs) {
    if (pack.kind === "stems-presets" && pack.distribution !== "private") throw new Error("Stems/Presets packs are Private only.");
    requireReference(users, pack.ownerId);
    for (const id of pack.dubIds ?? []) requireReference(dubs, id);
    for (const grant of pack.grants ?? []) requireReference(users, grant.userId);
    if (pack.artworkUploadId) requireReference(uploadIds, pack.artworkUploadId);
    if (pack.bundleRequest) {
      if (pack.kind !== "stems-presets" || pack.status !== "published" || pack.distribution !== "private"
        || !Array.isArray(pack.presetIds) || !pack.dubIds.length && !pack.presetIds.length
        || new Set(pack.presetIds).size !== pack.presetIds.length
        || pack.presetIds.some((id) => !data.uploads.some((upload) =>
          upload.id === id && upload.type === "preset" && upload.userId === pack.ownerId))) {
        throw new Error("Invalid private Stems/Presets bundle.");
      }
    }
  }
  for (const share of data.dubShares) {
    requireReference(dubs, share.dubId);
    requireReference(users, share.senderId);
    requireReference(users, share.recipientId);
  }
  const friendships = new Set(data.friendships.map((item) => item.id));
  const validateDeliveryRequest = (value) => {
    if (value !== undefined && (!value || typeof value.id !== "string" || !/^[a-zA-Z0-9:_-]{1,128}$/.test(value.id)
      || typeof value.signature !== "string" || !/^[a-f0-9]{64}$/.test(value.signature))) throw new Error("Invalid delivery request metadata.");
  };
  for (const conversation of data.conversations) {
    requireReference(users, conversation.ownerId);
    requireReference(friendships, conversation.buddyId);
    for (const message of conversation.messages) validateDeliveryRequest(message.deliveryRequest);
  }
  for (const group of data.groupConversations) {
    validateDeliveryRequest(group.creationRequest);
    requireReference(users, group.creatorId);
    if (typeof group.id !== "string" || typeof group.name !== "string" || !group.name.trim() || group.name.length > 80
      || typeof group.archived !== "boolean" || !Array.isArray(group.members) || !Array.isArray(group.invitations)
      || !Array.isArray(group.messages) || !Number.isInteger(group.nextSequence) || group.nextSequence < 1
      || group.members.length + group.invitations.length > 20
      || new Set([...group.members, ...group.invitations].map((item) => item.userId)).size !== group.members.length + group.invitations.length) {
      throw new Error("Invalid group conversation.");
    }
    for (const member of group.members) {
      requireReference(users, member.userId);
      if (!Number.isInteger(member.readSequence) || member.readSequence < 0 || member.readSequence >= group.nextSequence) throw new Error("Invalid group read marker.");
    }
    if (!group.members.some((member) => member.userId === group.creatorId)) throw new Error("Group creator must remain in the group.");
    for (const invite of group.invitations) {
      requireReference(users, invite.userId);
      if (typeof invite.id !== "string") throw new Error("Invalid group invitation.");
    }
    let sequence = 0;
    for (const message of group.messages) {
      requireReference(users, message.senderId);
      if (!Number.isInteger(message.sequence) || message.sequence <= sequence || message.sequence >= group.nextSequence) throw new Error("Invalid group message sequence.");
      sequence = message.sequence;
    }
  }
}

export async function readCommunityMigration() {
  const sql = (await readFile(new URL("./community-postgres.sql", import.meta.url), "utf8")).replace(/\r\n?/g, "\n");
  const upgrade = (await readFile(new URL("./community-postgres-v8.sql", import.meta.url), "utf8")).replace(/\r\n?/g, "\n");
  const accountUpgrade = (await readFile(new URL("./community-postgres-v9.sql", import.meta.url), "utf8")).replace(/\r\n?/g, "\n");
  const audienceUpgrade = (await readFile(new URL("./community-postgres-v10.sql", import.meta.url), "utf8")).replace(/\r\n?/g, "\n");
  const samplesUpgrade = (await readFile(new URL("./community-postgres-v11.sql", import.meta.url), "utf8")).replace(/\r\n?/g, "\n");
  const samplesMigration = (await readFile(new URL("./privateSamplesMigration.mjs", import.meta.url), "utf8")).replace(/\r\n?/g, "\n");
  const stemsUpgrade = (await readFile(new URL("./community-postgres-v12.sql", import.meta.url), "utf8")).replace(/\r\n?/g, "\n");
  const stemsMigration = (await readFile(new URL("./stemsPresetsMigration.mjs", import.meta.url), "utf8")).replace(/\r\n?/g, "\n");
  const v10 = sql + upgrade + accountUpgrade + audienceUpgrade;
  const v11 = v10 + samplesUpgrade + samplesMigration;
  return { files: ["community-postgres.sql", "community-postgres-v8.sql", "community-postgres-v9.sql",
    "community-postgres-v10.sql", "community-postgres-v11.sql", "privateSamplesMigration.mjs",
    "community-postgres-v12.sql", "stemsPresetsMigration.mjs"],
    sql, upgrade, accountUpgrade, audienceUpgrade, samplesUpgrade, stemsUpgrade, previousChecksum: createHash("sha256").update(sql).digest("hex"),
    groupChecksum: createHash("sha256").update(sql + upgrade).digest("hex"),
    accountChecksum: createHash("sha256").update(sql + upgrade + accountUpgrade).digest("hex"),
    audienceChecksum: createHash("sha256").update(v10).digest("hex"),
    privateSamplesChecksum: createHash("sha256").update(v11).digest("hex"),
    checksum: createHash("sha256").update(v11 + stemsUpgrade + stemsMigration).digest("hex") };
}

export function createCommunityPostgres(config, { logger = console } = {}) {
  config = readCommunityDatabaseConfig({
    COMMUNITY_STORAGE: "postgres", COMMUNITY_DATABASE_URL: config.connectionString, COMMUNITY_DATABASE_NAME: config.name,
  });
  const pool = new pg.Pool({
    connectionString: config.connectionString, max: 3, connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 10000, statement_timeout: 10000, lock_timeout: 5000,
    idle_in_transaction_session_timeout: 120000, application_name: "cre8-community-compat",
  });
  pool.on("error", (error) => logger.error("Community idle database connection failed.", { code: error.code }));
  let queue = Promise.resolve();
  let pending = 0;
  const state = () => {
    const current = commitContext.getStore();
    if (!current || current.owner !== storage) throw new Error("Community state accessed outside its transaction.");
    return current;
  };
  const data = new Proxy({}, {
    get: (_, key) => state().data[key],
    set: (_, key, value) => { state().data[key] = value; return true; },
    ownKeys: () => Reflect.ownKeys(state().data),
    getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
  });
  const sessions = {
    get(token) { return /^[a-f0-9]{64}$/.test(token ?? "") ? state().sessions.get(hashToken(token)) : undefined; },
    set(token, session) { state().sessions.set(hashToken(token), session); },
    delete(token) { if (typeof token === "string") state().sessions.delete(hashToken(token)); },
  };
    async function check(client, { allowEmpty = false } = {}) {
      const { checksum } = await readCommunityMigration();
      const { rows } = await client.query("SELECT * FROM cre8_community.metadata WHERE singleton = true FOR UPDATE");
      if (rows.length !== 1 || rows[0].migration_checksum !== checksum || rows[0].data_schema !== 12) {
        throw new Error("Community database schema/checksum mismatch. Run the reviewed db:migrate command; unknown checksums require investigation.");
      }
      if (!allowEmpty && !rows[0].initialized) {
        throw new Error("Community database is missing explicit initialization. Use db:adopt-existing for validated existing records, or an explicit import for an empty database.");
      }
      return rows[0];
    }
  async function writeCollections(client, data, original) {
    for (const key of communityCollections) {
      const encoded = JSON.stringify(data[key]);
      if (encoded === original.get(key)) continue;
      await client.query("DELETE FROM cre8_community.records WHERE collection = $1", [key]);
      await client.query(`INSERT INTO cre8_community.records(collection, position, payload)
        SELECT $1, ordinal::integer - 1, value FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY AS item(value, ordinal)`,
      [key, encoded]);
    }
  }
  async function readState(client) {
    const data = { schemaVersion: 12 };
    for (const key of communityCollections) data[key] = [];
    const result = await client.query("SELECT collection, payload FROM cre8_community.records ORDER BY collection, position");
    for (const { collection, payload } of result.rows) {
      if (!communityCollections.includes(collection)) throw new Error("Community database contains an unsupported collection.");
      data[collection].push(payload);
    }
    return data;
  }
  async function migrateSchema(client) {
    await client.query("SELECT pg_advisory_xact_lock(794821010)");
    const existing = await client.query("SELECT to_regnamespace('cre8_community') AS namespace");
    const migration = await readCommunityMigration();
    if (!existing.rows[0].namespace) {
      const foreign = await client.query("SELECT tablename FROM pg_tables WHERE schemaname NOT IN ('pg_catalog', 'information_schema') AND schemaname NOT LIKE 'pg_toast%'");
      if (foreign.rowCount) throw new Error("Refusing to initialize community storage in a database containing other tables.");
      for (const sql of [migration.sql, migration.upgrade, migration.accountUpgrade, migration.audienceUpgrade, migration.samplesUpgrade, migration.stemsUpgrade]) {
        await client.query(sql);
      }
      await client.query("INSERT INTO cre8_community.metadata(singleton, migration_checksum, data_schema) VALUES (true, $1, 12)", [migration.checksum]);
    } else {
      const { rows } = await client.query("SELECT * FROM cre8_community.metadata WHERE singleton = true FOR UPDATE");
      const version = rows[0]?.data_schema;
      const legacyChecksums = new Map([[7, migration.previousChecksum], [8, migration.groupChecksum],
        [9, migration.accountChecksum], [10, migration.audienceChecksum], [11, migration.privateSamplesChecksum]]);
      if (rows.length === 1 && legacyChecksums.has(version) && legacyChecksums.get(version) === rows[0].migration_checksum) {
        // v9 updates both group constraints without imposing v8 on the existing v7 row.
        if (version < 9) await client.query(migration.accountUpgrade);
        if (version < 10) await client.query(migration.audienceUpgrade);
        const releases = await client.query("SELECT collection, position, payload FROM cre8_community.records WHERE collection IN ('dubs', 'packs')");
        const data = { dubs: [], packs: [] };
        const originals = releases.rows.map(({ collection, payload }) => {
          data[collection].push(payload);
          return JSON.stringify(payload);
        });
        if (version < 11) migratePrivateSamples(data);
        migrateStemsPresets(data);
        for (const [index, { collection, position, payload }] of releases.rows.entries()) {
          const encoded = JSON.stringify(payload);
          if (encoded !== originals[index]) {
            await client.query("UPDATE cre8_community.records SET payload = $3::jsonb WHERE collection = $1 AND position = $2", [collection, position, encoded]);
          }
        }
        if (version < 11) await client.query(migration.samplesUpgrade);
        await client.query(migration.stemsUpgrade);
        await client.query("UPDATE cre8_community.metadata SET migration_checksum = $1, revision = revision + 1", [migration.checksum]);
      }
    }
    return check(client, { allowEmpty: true });
  }
  async function migrationTransaction(work) {
    const client = await pool.connect();
    let discard = false;
    try {
      await client.query("BEGIN");
      const result = await work(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      try { await client.query("ROLLBACK"); } catch (rollbackError) {
        discard = true;
        logger.error("Community migration transaction rollback failed.", { code: rollbackError.code ?? rollbackError.name });
      }
      throw error;
    } finally { client.release(discard); }
  }
  const storage = {
    pool, data, sessions,
    markDirty() { state().dirty = true; },
    async migrate() {
      await migrationTransaction(migrateSchema);
    },
    async check() {
      return migrationTransaction(async (client) => {
        const metadata = await check(client);
        const data = await readState(client);
        validateCommunityState(data);
        return { data_schema: metadata.data_schema, initialized: metadata.initialized,
          migration_checksum: metadata.migration_checksum, revision: metadata.revision,
          counts: Object.fromEntries(communityCollections.map((key) => [key, data[key].length])) };
      });
    },
    async adoptExisting(acknowledgement) {
      if (acknowledgement !== "existing-records-backup-verified") {
        throw new Error("Adoption requires COMMUNITY_ADOPT_ACK=existing-records-backup-verified, a verified backup and stopped writers.");
      }
      return migrationTransaction(async (client) => {
        const metadata = await migrateSchema(client);
        const data = await readState(client);
        if (!data.users.length) throw new Error("Community adoption requires existing accounts; empty databases need explicit import/bootstrap.");
        validateCommunityState(data);
        if (!metadata.initialized) {
          await client.query("UPDATE cre8_community.metadata SET initialized = true, revision = revision + 1 WHERE singleton = true");
        }
        await check(client);
        return { alreadyInitialized: metadata.initialized,
          counts: Object.fromEntries(communityCollections.map((key) => [key, data[key].length])) };
      });
    },
    async initialize(initial) {
      validateCommunityState(initial);
      const client = await pool.connect();
      let discard = false;
      try {
        await client.query("BEGIN");
        const metadata = await check(client, { allowEmpty: true });
        const existing = await client.query("SELECT 1 FROM cre8_community.records LIMIT 1");
        if (metadata.initialized || existing.rowCount) throw new Error("Community import/seed refuses to overwrite an existing database.");
        await writeCollections(client, initial, new Map());
        await client.query("UPDATE cre8_community.metadata SET initialized = true, revision = revision + 1");
        await client.query("COMMIT");
      } catch (error) {
        try { await client.query("ROLLBACK"); } catch (rollbackError) {
          discard = true;
          logger.error("Community import rollback failed.", { code: rollbackError.code ?? rollbackError.name });
        }
        throw error;
      } finally { client.release(discard); }
    },
    run(token, work) {
      if (pending >= 16) return Promise.reject(Object.assign(new Error("Community transaction admission limit reached."), { code: "COMMUNITY_BUSY" }));
      pending++;
      const execute = async () => {
        const client = await pool.connect();
        const context = {
          owner: storage, effects: [], rollbackEffects: [], response: null, status: 200,
          sessions: new Map(), data: { schemaVersion: 12 }, dirty: false, finished: false,
        };
        let discard = false;
        let committing = false;
        try {
          await client.query("BEGIN");
          await check(client);
          const result = await client.query("SELECT collection, payload FROM cre8_community.records ORDER BY collection, position");
          for (const key of communityCollections) context.data[key] = [];
          for (const row of result.rows) context.data[row.collection].push(row.payload);
          const original = new Map(communityCollections.map((key) => [key, JSON.stringify(context.data[key])]));
          if (/^[a-f0-9]{64}$/.test(token ?? "")) {
            const result = await client.query("SELECT user_id, expires_at, credential_version FROM cre8_community.sessions WHERE token_hash = $1 AND expires_at > now()", [hashToken(token)]);
            if (result.rowCount) context.sessions.set(hashToken(token), { userId: result.rows[0].user_id, expiresAt: result.rows[0].expires_at.getTime(), credentialVersion: result.rows[0].credential_version });
          }
          const originalSessions = new Map(context.sessions);
          return await commitContext.run(context, async () => {
            const value = await work();
            if (context.status >= 400) {
              await client.query("ROLLBACK");
              context.finished = true;
              for (const effect of context.rollbackEffects) await effect();
            } else {
              if (context.dirty) {
                await writeCollections(client, context.data, original);
                await client.query("UPDATE cre8_community.metadata SET revision = revision + 1");
              }
              for (const [hash, session] of context.sessions) {
                if (originalSessions.get(hash) === session) continue;
                await client.query("INSERT INTO cre8_community.sessions(token_hash, user_id, expires_at, credential_version) VALUES ($1, $2, $3, $4)", [hash, session.userId, new Date(session.expiresAt), session.credentialVersion]);
              }
              for (const hash of originalSessions.keys()) {
                if (!context.sessions.has(hash)) await client.query("DELETE FROM cre8_community.sessions WHERE token_hash = $1", [hash]);
              }
              await client.query("DELETE FROM cre8_community.sessions WHERE expires_at <= now()");
              committing = true;
              await client.query("COMMIT");
              context.finished = true;
              for (const effect of context.effects) {
                try { await effect(); }
                catch (error) { logger.error("Community post-commit effect failed.", { code: error.code ?? error.name }); }
              }
            }
            await context.response?.();
            return value;
          });
        } catch (error) {
          try { await client.query("ROLLBACK"); } catch (rollbackError) {
            discard = true;
            logger.error("Community transaction rollback failed.", { code: rollbackError.code ?? rollbackError.name });
          }
          if (!discard && !committing && !context.finished) {
            for (const effect of context.rollbackEffects) {
              try { await effect(); }
              catch (cleanupError) { logger.error("Community rollback cleanup failed.", { code: cleanupError.code ?? cleanupError.name }); }
            }
          }
          // A lost COMMIT acknowledgment is ambiguous: leave new media for reconciliation.
          throw error;
        } finally { client.release(discard); }
      };
      const result = queue.then(execute).finally(() => { pending--; });
      queue = result.catch(() => {});
      return result;
    },
    close: () => pool.end(),
  };
  return storage;
}
