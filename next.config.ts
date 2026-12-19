import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	reactStrictMode: true,
	// This standalone demo does not need Next's generated agent docs files.
	agentRules: false,
} as NextConfig;

export default nextConfig;
