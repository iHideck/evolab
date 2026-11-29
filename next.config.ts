import type { NextConfig } from "next";

// GitHub Pages のプロジェクトのサイト（https://ihideck.github.io/evolab/）に置くため、/evolab の下に書き出す
const nextConfig: NextConfig = {
  output: "export",
  basePath: "/evolab",
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
