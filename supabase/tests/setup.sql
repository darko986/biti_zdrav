-- Samo za praznu lokalnu testnu bazu, bez Supabase projekta i stvarnih naloga.
-- Primijeniti iz korijena repozitorijuma sa psql -X -v ON_ERROR_STOP=1 -f supabase/tests/pages.sql
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(
  id uuid primary key, raw_app_meta_data jsonb default '{}',
  email text unique, email_change text, deleted_at timestamptz, encrypted_password text
);
create function auth.uid() returns uuid language sql stable as $$
  select current_setting('request.jwt.claim.sub', true)::uuid
$$;
grant usage on schema auth to authenticated;

\ir ../migrations/20261230144938_bz_team.sql
begin;
\ir ../migrations/20261230201745_blog.sql
\ir ../migrations/20261230205427_page_content.sql
\ir ../migrations/20261231090428_align_content_names.sql
\ir ../migrations/20261231093353_team_profiles.sql
\ir ../migrations/20261231095231_team_roles_and_removal.sql
\ir ../migrations/20261231100356_change_member_role.sql
\ir ../migrations/20261231105542_moderator_publishing.sql
\ir ../migrations/20261231110946_service_card_sections.sql
commit;
