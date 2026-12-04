-- Run by export.sh against the OLD database; writes one CSV per table into the current folder.
\copy (select id, email::text, password_hash, role, email_verified_at, full_name, first_name, job_title, company_name, main_specialization, phone, contact_email::text, website, linkedin, bio, show_contact_email, show_phone, profile_image_key, profile_image_url, membership_tier, tags, card_background_preset, card_background_key, app_base_until, entitlements, calendar_token, deleted_at, created_at from users) to 'users.csv' csv header
\copy (select email::text, full_name, used, used_by, created_by, created_at from allowed_members) to 'allowed_members.csv' csv header
\copy (select owner_user_id, contact_user_id, created_at from contacts) to 'contacts.csv' csv header
\copy (select id, requester_id, recipient_id, status, created_at, responded_at from connection_requests) to 'connection_requests.csv' csv header
\copy (select id, sender_id, recipient_id, message, value_points, client_op_id, seen_at, created_at from gratitude_cards) to 'gratitude_cards.csv' csv header
\copy (select name, active, weight from keti_components) to 'keti_components.csv' csv header
\copy (select id, sender_id, recipient_id, body, image_key, client_op_id, created_at, read_at, edited_at, deleted_at from messages) to 'messages.csv' csv header
\copy (select id, title, description, location, starts_at, ends_at, created_by, created_at, modified_at from events) to 'events.csv' csv header
\copy (select event_id, user_id, created_at from event_attendees) to 'event_attendees.csv' csv header
