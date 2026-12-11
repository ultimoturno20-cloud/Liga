# Ultimo Turno Liga

Plataforma de las ligas de Pokémon TCG de Ultimo Turno: la liga presencial de los viernes (**Local**) y la liga online en Pokémon TCG Live (**Live**).

## Qué hace

- **Cuentas.** Registro con email o Google. El rol (jugador u organizador) depende de la cuenta.
- **Ligas.** Ligas en curso, próximas y anteriores, con inscripción.
- **En vivo.** Ronda actual, mesa, rival y reloj. Los jugadores reportan su resultado desde el celular y todo se actualiza solo (Supabase Realtime).
- **Rondas suizas.** Emparejamiento por puntos sin revanchas, bye automático, rondas sugeridas según TOM (configurables por liga), mejor de 1 o de 3.
- **Tablas.** Tabla de la fecha con desempates oficiales (OMW% y OOMW%) y tabla de temporada con puntos por puesto, estilo F1 (configurable).
- **Créditos de tienda.** Movimientos por jugador. Al cerrar una fecha se asignan los premios por puesto, y el organizador puede sumar o descontar a mano.
- **Panel del organizador.** Ligas, fechas, check-in, generar rondas, confirmar o corregir resultados, cerrar la fecha.
- **Check-in con QR.** Cada fecha tiene un código QR para que los jugadores se anoten al llegar.
- **Pantalla para TV.** `/tv/<id de la fecha>` muestra los emparejamientos en grande, ordenados por nombre, con el reloj.
- **Importar desde TOM.** Se puede subir el `.tdf` de TOM para cargar jugadores, rondas y resultados. El formato no es público, así que conviene validarlo con un archivo real.

## Stack

- Next.js 16 (App Router, Cache Components) + TypeScript
- Supabase: Postgres, Auth, Realtime y permisos por fila (RLS)
- Hosting recomendado: Vercel, en el subdominio `liga.ultimoturno.app`

## Puesta en marcha

### 1. Supabase

1. Creá un proyecto en [supabase.com](https://supabase.com).
2. Aplicá el esquema: `npx supabase link --project-ref <ref>` y después `npx supabase db push`. También podés pegar `supabase/migrations/*.sql` en el SQL Editor.
3. En **Authentication > URL Configuration**, poné la URL del sitio (`https://liga.ultimoturno.app`) y agregá `https://liga.ultimoturno.app/auth/callback` a las URLs de redirección.
4. (Opcional) Activá Google en **Authentication > Providers**.
5. Registrate en la web y hacete organizador desde el SQL Editor:

   ```sql
   update profiles set role = 'admin'
   where id = (select id from auth.users where email = 'TU-EMAIL');
   ```

### 2. Variables de entorno

Copiá `.env.example` como `.env.local` y completá la URL y la publishable key del proyecto.

### 3. Correr en local

```bash
npm install
npx supabase start      # Supabase local con Docker; aplica migraciones y supabase/seed.sql
npm run dev             # http://localhost:3000
```

El seed crea dos cuentas de prueba con la contraseña `liga1234`: `organizador@ultimoturno.app` y `tomas@demo.com`.

### 4. Deploy en Vercel

1. Importá el repo en Vercel y cargá las dos variables de entorno.
2. En **Domains**, agregá `liga.ultimoturno.app`.
3. En el DNS de `ultimoturno.app`, creá un registro `CNAME` `liga` → `cname.vercel-dns.com`.

## Scripts

- `npm run dev`: servidor de desarrollo
- `npm test`: tests del motor suizo y del importador de TOM
- `npm run lint`: lint
- `npm run build`: build de producción

## Estructura

```
src/lib/swiss.ts        Emparejamientos, tabla y desempates (funciones puras, con tests)
src/lib/tom.ts          Parser de archivos .tdf de TOM
src/lib/data.ts         Acceso a datos del lado del servidor
src/app/ligas           Ligas, vista en vivo y tablas
src/app/panel           Panel del organizador y server actions
src/app/tv              Pantalla para TV
src/app/checkin         Check-in con QR
supabase/migrations     Esquema, RLS y funciones (report_result, confirm_result, check_in)
```

## Próximos pasos

- Avisos en el celular al salir cada ronda (Web Push).
- Top cut en eliminación directa.
- Carga de listas de mazos y estadísticas.
