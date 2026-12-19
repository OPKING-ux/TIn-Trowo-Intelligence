import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	reactStrictMode: true,
	// Twilio webhooks POST to the exact URL configured in the console; never
	// 308-redirect a trailing-slash variant (Twilio rejects text/plain redirects
	// as error 12300 Invalid Content-Type).
	skipTrailingSlashRedirect: true,
	// This standalone demo does not need Next's generated agent docs files.
	agentRules: false,
} as NextConfig;

export default nextConfig;
