import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
	title: "TIn — Trowo Intelligence",
	description:
		"An AI agent that reads a small business's data, explains what changed, and drafts actions for approval.",
};

export default function RootLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	return (
		<html lang="en">
			<body>{children}</body>
		</html>
	);
}
