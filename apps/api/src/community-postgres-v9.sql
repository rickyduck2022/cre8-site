ALTER TABLE cre8_community.metadata DROP CONSTRAINT metadata_data_schema_check;
UPDATE cre8_community.metadata SET data_schema = 9;
ALTER TABLE cre8_community.metadata ADD CONSTRAINT metadata_data_schema_check CHECK (data_schema = 9);
ALTER TABLE cre8_community.records DROP CONSTRAINT records_collection_check;
ALTER TABLE cre8_community.records ADD CONSTRAINT records_collection_check CHECK (collection IN (
  'users', 'artists', 'dubs', 'friendships', 'conversations', 'likes',
  'downloads', 'crates', 'uploads', 'dubGrants', 'aListApplications',
  'aListAccessDecisions', 'notifications', 'dubShares', 'pushSubscriptions', 'packs',
  'groupConversations', 'accountMail'
));
UPDATE cre8_community.records AS account SET payload = account.payload || jsonb_build_object(
  'credentialVersion', 0,
  'isArtist', EXISTS (SELECT 1 FROM cre8_community.records AS owned WHERE
    (owned.collection = 'artists' AND owned.payload->>'userId' = account.payload->>'id')
    OR (owned.collection = 'dubs' AND owned.payload->>'uploaderId' = account.payload->>'id')
    OR (owned.collection = 'packs' AND owned.payload->>'ownerId' = account.payload->>'id')),
  'legacyUploadAccess', EXISTS (SELECT 1 FROM cre8_community.records AS owned WHERE
    (owned.collection = 'artists' AND owned.payload->>'userId' = account.payload->>'id')
    OR (owned.collection = 'dubs' AND owned.payload->>'uploaderId' = account.payload->>'id')
    OR (owned.collection = 'packs' AND owned.payload->>'ownerId' = account.payload->>'id'))
) WHERE account.collection = 'users';
CREATE UNIQUE INDEX community_email ON cre8_community.records(lower(payload->>'email')) WHERE collection = 'users';
CREATE UNIQUE INDEX community_pending_email ON cre8_community.records(lower(payload->>'pendingEmail')) WHERE collection = 'users';
ALTER TABLE cre8_community.sessions ADD COLUMN credential_version integer NOT NULL DEFAULT 0;
