-- Puntos de temporada por asistencia: se suman por cada fecha jugada, además de los del puesto.
alter table public.leagues
  add column attendance_points int not null default 1 check (attendance_points between 0 and 10);
