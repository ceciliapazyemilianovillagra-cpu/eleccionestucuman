import type { NextConfig } from "next";

// El frontend no necesita un servidor de Next: la API y la lógica sensible
// están en Supabase. Esto permite servir /panel y /comicios desde un CDN.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
};

export default nextConfig;
