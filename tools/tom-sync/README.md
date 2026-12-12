# Último Turno – TOM (programa para la PC del local)

Vigila la carpeta donde TOM guarda los torneos y, cada vez que TOM guarda un `.tdf`,
lo sube a `POST /api/tom/sync` con el código del local (Panel → PC del local).
Solo abre los archivos para lectura: nunca los modifica.

- Configuración: `%APPDATA%\UltimoTurnoLiga\config.json` (código, carpeta y servidor).
- `--reconfigurar` vuelve a pedir código y carpeta. `--servidor http://localhost:3000` para probar.
- Compilar: `./build.sh` (deja el `.exe` en `public/descargas/`).
