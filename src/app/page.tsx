/**
 * Root page — opens straight into the TIn chat with seeded demo data.
 * No login, no setup. The demo dashboard lives at /dashboard.
 */
import Link from "next/link";
import { TinChat } from "@/components/tin/TinChat";

export default function HomePage() {
	return (
		<main className="h-[100dvh] bg-ink flex flex-col">
			<div className="fixed top-3 right-3 z-50">
				<Link
					href="/dashboard"
					className="px-3 py-1.5 rounded-lg border border-ink-3 bg-ink-2 text-ghost text-[12px] font-medium no-underline hover:border-accent"
				>
					Demo dashboard
				</Link>
			</div>
			<TinChat variant="full" />
		</main>
	);
}
