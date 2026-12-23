import type { NextConfig } from "next";

// No GitHub Pages o site fica em /<repositório>; localmente, na raiz.
const basePath = process.env.PAGES_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  devIndicators: false,
  reactCompiler: true,
};

export default nextConfig;
