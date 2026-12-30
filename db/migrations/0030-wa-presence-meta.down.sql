drop table if exists wa_message_meta;
alter table wa_contacts drop column if exists last_seen_at;
alter table wa_contacts drop column if exists presence_state;
alter table wa_contacts drop column if exists presence_updated_at;
