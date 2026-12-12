#!/bin/sh
# Compila el programa para Windows y lo deja en public/descargas (se descarga desde Panel → PC del local).
# El ícono sale de rsrc_windows_amd64.syso (generado con go-winres a partir de public/icon-512.png).
set -e
cd "$(dirname "$0")"
GOOS=windows GOARCH=amd64 go build -trimpath -ldflags "-s -w" -o ../../public/descargas/UltimoTurno-TOM.exe .
