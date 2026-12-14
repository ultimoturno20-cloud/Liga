-- Frase libre del jugador (hasta 40 caracteres). Los títulos especiales con color siguen en players.title.
alter table public.players
  add column motto text check (motto is null or (char_length(motto) between 1 and 40 and motto !~ '[\n\r]'));

-- Los títulos libres de la primera versión pasan a ser la frase del jugador.
alter table public.players disable trigger guard_player_update;
update public.players set motto = case title
  when 'dragones' then 'Domador de dragones' when 'fuego' then 'Entrenador de fuego'
  when 'agua' then 'Maestro del agua' when 'bosque' then 'Guardián del bosque'
  when 'rayos' then 'Cazador de rayos' when 'sombras' then 'Señor de las sombras'
  when 'psiquico' then 'Mente psíquica' when 'luchador' then 'Luchador incansable'
  when 'acero' then 'Corazón de acero' when 'hada' then 'Encanto de hada'
  when 'incoloro' then 'Fiel a lo incoloro' when 'shiny' then 'Cazador de shinies'
  when 'holos' then 'Coleccionista de holos' when 'sobres' then 'Abridor serial de sobres'
  when 'meta' then 'Lector del meta' when 'rogue' then 'Mazo rogue, sin miedo'
  when 'suerte' then 'Bendecido por la moneda' when 'mulligan' then 'Rey del mulligan'
  when 'premios' then 'Último premio, último turno' when 'novato' then 'Aprendiz con hambre'
  when 'viernes' then 'Vive para los viernes' when 'online' then 'Leyenda de TCG Live'
  end, title = null
where title in ('dragones','fuego','agua','bosque','rayos','sombras','psiquico','luchador','acero','hada','incoloro',
  'shiny','holos','sobres','meta','rogue','suerte','mulligan','premios','novato','viernes','online');
alter table public.players enable trigger guard_player_update;
