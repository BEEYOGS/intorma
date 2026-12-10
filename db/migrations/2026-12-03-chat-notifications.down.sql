drop index if exists web_push_subscriptions_customer_idx;
alter table web_push_subscriptions drop constraint if exists web_push_subscriptions_owner_check;
alter table web_push_subscriptions drop column if exists last_seen_at;
alter table web_push_subscriptions drop column if exists customer_id;
drop table if exists notification_preferences;
drop table if exists app_notifications;
drop table if exists messages;
drop table if exists conversation_participants;
drop table if exists conversations;
