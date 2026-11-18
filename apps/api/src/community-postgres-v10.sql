ALTER TABLE cre8_community.metadata DROP CONSTRAINT metadata_data_schema_check;
UPDATE cre8_community.metadata SET data_schema = 10;
ALTER TABLE cre8_community.metadata ADD CONSTRAINT metadata_data_schema_check CHECK (data_schema = 10);
UPDATE cre8_community.records
SET payload = jsonb_set(payload, '{aListPublic}', 'false'::jsonb)
WHERE collection IN ('dubs', 'packs') AND payload->>'distribution' = 'alist';
UPDATE cre8_community.records
SET payload = jsonb_set(payload, '{draftAudience,aListPublic}', 'false'::jsonb)
WHERE collection = 'dubs' AND payload->'draftAudience'->>'distribution' = 'alist';
