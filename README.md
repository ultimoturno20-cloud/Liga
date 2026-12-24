# Ultimo Turno Liga

Plataforma de las ligas de Pokémon TCG de Ultimo Turno: la liga presencial de los viernes (**Local**) y la liga online en Pokémon TCG Live (**Live**).

## Qué hace

- **Cuentas.** Registro con email. El rol (jugador u organizador) depende de la cuenta.
- **Ligas.** Ligas en curso, próximas y anteriores, con inscripción.
- **En vivo.** Ronda actual, mesa, rival y reloj. Los jugadores reportan su resultado desde el celular y todo se actualiza solo (Supabase Realtime).
- **Rondas suizas.** Emparejamiento por puntos sin revanchas, bye automático, rondas sugeridas según TOM (configurables por liga), mejor de 1 o de 3.
- **Tablas.** Tabla de la fecha con desempates oficiales (OMW% y OOMW%) y tabla de temporada con puntos por puesto, estilo F1 (configurable).
- **Créditos de tienda.** Movimientos por jugador. Al cerrar una fecha se asignan los premios por puesto, y el organizador puede sumar o descontar a mano.
- **Créditos por fecha.** En Panel → fecha se cargan los créditos por puesto de esa fecha. El Panel propone el reparto (30/20/14/12/6/6/6/6 %) según jugadores, entrada y descuento por jugador, y se pueden dejar en cero los puestos con otro premio. Si la fecha no tiene montos propios, usa los de la liga.
- **Usuarios.** Panel → Usuarios lista todas las cuentas y los jugadores sin cuenta (importados de TOM) con email, Player ID, alta, fechas jugadas y saldo, con buscador y filtros. Cada usuario tiene su ficha con datos, movimientos de créditos y un formulario para sumar o descontar.
- **Cuentas y jugadores de TOM.** Si alguien se registra (o carga en Editar perfil) con un Player ID que ya jugó sin cuenta, la cuenta toma ese jugador con todo su historial y créditos. Si no se vinculó solo (se registró sin Player ID o con uno mal escrito), el organizador lo une desde la ficha del usuario en Panel → Usuarios.
- **Cuentas duplicadas.** Panel → Usuarios sugiere qué cuentas parecen ser de un jugador sin cuenta (nombre igual, corto o con una letra cambiada, Player ID casi igual, nombre en el email), con el motivo de cada coincidencia. El organizador las une o las descarta; nunca se unen solas. Las reglas están en `src/lib/duplicates.ts`.
- **«¿Sos vos?».** El perfil de un jugador sin cuenta lo invita a registrarse con su Player ID y quedarse con su historial. `/sumate` explica qué es el Player ID y Panel → Cartel con QR (`/sumate/cartel`) tiene un A4 para imprimir. El link nunca lleva el Player ID, y ese número solo lo leen su dueño (`my_pokemon_id()`) y el staff (`staff_users()`).
- **Panel del organizador.** Ligas, fechas, check-in, generar rondas, confirmar o corregir resultados, cerrar la fecha.
- **Inscripción online a las fechas.** Los jugadores se anotan desde la página de la liga, con cupo por fecha (si se llena, lista de espera que avanza sola cuando alguien se baja o se agranda el cupo). Si la fecha tiene entrada, pueden pagarla antes con créditos de tienda (se devuelven si se bajan) o por transferencia al alias de la liga (el organizador la confirma). En Panel → fecha se ven inscriptos, pagos y se los pasa al check-in.
- **Revisión antes de cerrar la fecha.** El Panel avisa si una fecha ya se jugó y sigue abierta. «Revisar y cerrar la fecha» muestra qué falta (resultados, rondas, finalizar en TOM), empates en el corte del top 8, el top 8 con sus créditos y si el orden coincide con las posiciones finales de TOM. Recién ahí se confirma el cierre. Las posiciones de TOM se guardan en `event_tom_files` cada vez que se sube el archivo.
- **Pagos de la fecha.** Panel → fecha → Pagos lista a todos los jugadores (anotados online, QR y TOM) para marcar desde el celular quién pagó en efectivo o por transferencia, con el total cobrado y lo que falta.
- **Check-in con QR.** Cada fecha tiene un código QR para que los jugadores se anoten al llegar.
- **Pantalla para TV.** `/tv/<id de la fecha>` muestra los emparejamientos en grande, ordenados por nombre, con el reloj.
- **Perfil de jugador.** Historial, récord, % de victorias, rivales frecuentes e insignias.
- **Títulos.** Cada jugador escribe en Editar perfil una frase libre que se ve debajo de su nombre, o se pone un título especial con color que se desbloquea con insignias (lista en `src/lib/titles.ts`).
- **Cierre de temporada.** Panel → liga → Cerrar temporada muestra el top 8 de la tabla con el premio de cada puesto (se cargan en Configuración). Al confirmar se congela el top 8, se acreditan los créditos y la liga pasa a Terminada. Se puede cerrar una sola vez y la tabla pública muestra al campeón y el top 8 final.
- **Catálogo de canje.** Los jugadores canjean créditos por productos en /catalogo (se descuentan al pedir y se devuelven si se rechaza o cancela). El organizador carga productos con foto, precio y stock y entrega o rechaza pedidos en Panel → Catálogo.
- **Stock de la tienda en el catálogo.** En Catálogo → Singles y Sellado aparece el stock del Admin 2.0 (publicadas, con unidades libres y precio), con buscador y filtros (tipo, expansión, rareza, idioma, orden y «Solo lo que me alcanza» con el saldo del jugador); los productos sellados del stock van a la pestaña Sellado. Se pagan con créditos al precio de venta de la tienda (1 crédito = $1). Al canjear, la base de la liga le pide a la del admin que reserve la unidad y en la misma operación descuenta los créditos; al marcar «Entregado» en Panel → Catálogo la carta sale del stock, y si se rechaza o cancela se libera la reserva y se devuelven los créditos. La conexión (URL y clave publicable del admin y una clave compartida) vive en `private.store_link`, que la API no expone; el admin guarda solo el hash de la clave en `liga_link`. Usa la extensión `http` de Postgres. Se puede pausar con `paused` en `private.store_link` (hoy está pausado).
- **Mazos.** Cada jugador carga su mazo por fecha; se publica al cerrar la fecha. Ranking de arquetipos por liga.
- **Imagen del top 8.** `/compartir/<id de la fecha>/top8` arma un PNG vertical para Instagram o WhatsApp.
- **Reportes.** Asistencia, jugadores nuevos y créditos entregados y canjeados por mes, en el Panel.
- **Avisos al celular.** Al publicar cada ronda, cada jugador recibe su mesa y rival (Web Push). En iPhone hay que agregar la página a la pantalla de inicio.
- **Importar desde TOM.** Se sube el `.tdf` de TOM en la página de la fecha. Se puede subir después de cada ronda: la web agrega las rondas nuevas, actualiza resultados y drops sin duplicar nada, y avisa a los jugadores su mesa. Probado con archivos reales de TOM 1.74.
- **Subida automática desde la PC del local.** Un programa para Windows (Panel → PC del local) vigila la carpeta de TOM y sube el torneo cada vez que TOM guarda, a la fecha de hoy de la liga Local. Se autentica con un código que se genera y revoca desde el Panel (en la base solo queda su hash). Necesita `SUPABASE_SECRET_KEY` en el servidor. Código en `tools/tom-sync`.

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
   Para los avisos al celular, agregá también `NEXT_PUBLIC_VAPID_PUBLIC_KEY` y `VAPID_PRIVATE_KEY`
   (se generan con `npx web-push generate-vapid-keys`). Sin ellas la liga funciona igual, sin avisos.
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

- Top cut en eliminación directa.
- Catálogo de canje de créditos.
- Pago de la inscripción con Mercado Pago (checkout y confirmación automática).
