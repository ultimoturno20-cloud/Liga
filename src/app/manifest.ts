import type { MetadataRoute } from "next";

// Permite instalar la liga en la pantalla de inicio (necesario para los avisos en iPhone).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Ultimo Turno Liga",
    short_name: "UT Liga",
    description: "Ligas de Pokémon TCG de Ultimo Turno: rondas en vivo, tablas y créditos.",
    start_url: "/ligas",
    display: "standalone",
    background_color: "#08080a",
    theme_color: "#08080a",
    lang: "es",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
