-- El trigger de alta no se llama por la API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
-- Reportar, confirmar y hacer check-in requieren sesión iniciada.
revoke execute on function public.report_result(uuid, text) from public, anon;
revoke execute on function public.confirm_result(uuid, text) from public, anon;
revoke execute on function public.check_in(uuid, text) from public, anon;
grant execute on function public.report_result(uuid, text) to authenticated;
grant execute on function public.confirm_result(uuid, text) to authenticated;
grant execute on function public.check_in(uuid, text) to authenticated;
-- is_staff() y my_player_id() se usan dentro de las políticas RLS y solo informan sobre quien llama.
