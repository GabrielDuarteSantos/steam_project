import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Estas duas opções já vêm ligadas no create-next-app. Com elas, toda busca
  // de dados precisa ficar dentro de um <Suspense> (veja /user/[id]/page.tsx).
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    // O <Image> só carrega imagens externas de domínios liberados aqui.
    // Os avatares da Steam ficam em subdomínios de steamstatic.com.
    remotePatterns: [{ protocol: "https", hostname: "**.steamstatic.com" }],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
