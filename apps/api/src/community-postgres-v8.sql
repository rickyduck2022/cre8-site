ALTER TABLE cre8_community.metadata DROP CONSTRAINT metadata_data_schema_check;
ALTER TABLE cre8_community.metadata ADD CONSTRAINT metadata_data_schema_check CHECK (data_schema = 8);
ALTER TABLE cre8_community.records DROP CONSTRAINT records_collection_check;
ALTER TABLE cre8_community.records ADD CONSTRAINT records_collection_check CHECK (collection IN (
  'users', 'artists', 'dubs', 'friendships', 'conversations', 'likes',
  'downloads', 'crates', 'uploads', 'dubGrants', 'aListApplications',
  'aListAccessDecisions', 'notifications', 'dubShares', 'pushSubscriptions', 'packs',
  'groupConversations'
));
