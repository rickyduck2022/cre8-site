ALTER TABLE cre8_community.metadata DROP CONSTRAINT metadata_data_schema_check;
UPDATE cre8_community.metadata SET data_schema = 11;
ALTER TABLE cre8_community.metadata ADD CONSTRAINT metadata_data_schema_check CHECK (data_schema = 11);
