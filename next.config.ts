import type { NextConfig } from "next";

const repoName = "pdf-studio";
const isGitHubPages = process.env.GITHUB_ACTIONS === "true";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  ...(isGitHubPages ? { basePath: `/${repoName}` } : {})
};

export default nextConfig;
