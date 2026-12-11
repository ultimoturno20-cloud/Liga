-- Datos de ejemplo para desarrollo local (supabase db reset).
-- Usuarios: organizador@ultimoturno.app y tomas@demo.com, contraseña "liga1234".
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'organizador@ultimoturno.app', crypt('liga1234', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Organización"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'tomas@demo.com', crypt('liga1234', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"display_name":"Tomás R.","tcg_live_user":"tomas.r#4410"}', now(), now(), '', '', '', '');
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), id, id::text, jsonb_build_object('sub', id::text, 'email', email), 'email', now(), now(), now()
  from auth.users where id in ('aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000002');
update public.profiles set role = 'organizer' where id = 'aaaaaaaa-0000-0000-0000-000000000001';

insert into public.players (display_name) select unnest(array[
  'Lucía M.','Facundo G.','Martina S.','Nicolás P.','Valentina C.','Joaquín B.','Camila F.',
  'Agustín L.','Sofía D.','Mateo V.','Julieta A.','Bruno H.','Florencia T.']);

insert into public.leagues (id, name, kind, status, format, starts_on, ends_on, credit_prizes) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'Liga Viernes', 'local', 'active', 'Estándar', '2026-11-27', '2027-02-26', '{3000,2000,1500,1000,500,500,500,500}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'Liga Online', 'live', 'active', 'Estándar', '2026-11-29', '2027-02-28', '{2000,1500,1000,500}'),
  ('bbbbbbbb-0000-0000-0000-000000000003', 'Liga Verano Expanded', 'local', 'upcoming', 'Expanded', '2027-01-08', '2027-03-26', '{}'),
  ('bbbbbbbb-0000-0000-0000-000000000004', 'Liga Primavera 2026', 'local', 'finished', 'Estándar', '2026-09-04', '2026-11-20', '{}');

insert into public.events (league_id, number, starts_at, status) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 1, '2026-12-11 19:00-03', 'checkin'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 1, '2026-12-13 18:00-03', 'scheduled');

insert into public.event_players (event_id, player_id, checked_in)
select e.id, p.id, true from public.events e cross join public.players p
 where e.league_id = 'bbbbbbbb-0000-0000-0000-000000000001' and p.display_name <> 'Organización';
