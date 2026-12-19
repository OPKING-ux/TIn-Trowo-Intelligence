/**
 * Demo dashboard shell — a minimal SME overview (not Trowo's dashboard) whose
 * numbers come from the same demo/seed.json the TIn agent reads, so the page
 * and the agent always agree.
 */
import { DEMO_BUSINESS_ID, getDemoStore } from "@/lib/tin/demo-store";
import { getDebtorsData, getSalesSummaryData } from "@/lib/tin/queries";
import { TinLauncher } from "@/components/tin/TinLauncher";

export const dynamic = "force-dynamic";

export default async function DemoDashboardPage() {
	const store = getDemoStore();
	const now = new Date();
	const businessName = (await store.getBusinessName(DEMO_BUSINESS_ID)) ?? "Your business";
	const debtors = await getDebtorsData(store, DEMO_BUSINESS_ID, now);
	const week = await getSalesSummaryData(store, DEMO_BUSINESS_ID, "week", now);
	const debtorsCount = "message" in debtors ? 0 : debtors.count;
	const outstanding =
		"message" in debtors ? "0" : debtors.totalOutstandingDisplay;

	return (
		<main className="min-h-screen bg-ink text-ghost">
			<div className="max-w-5xl mx-auto px-5 py-8">
				<header className="flex items-center justify-between gap-4 mb-8">
					<div>
						<p className="text-accent font-black text-[20px] m-0">Trowo</p>
						<p className="text-muted text-[13px] m-0">{businessName} · Demo data</p>
					</div>
				</header>

				<h1 className="text-[26px] font-bold m-0 mb-1">Overview</h1>
				<p className="text-muted text-[13px] m-0 mb-6">
					Static demo shell. The numbers below and the TIn agent read the same seeded data.
				</p>

				<section className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
					<Stat label="Revenue (last 7 days)" value={week.totalDisplay} sub={`${week.orderCount} orders`} />
					<Stat label="Unpaid invoices" value={String(debtorsCount)} sub="awaiting payment" />
					<Stat label="Outstanding" value={outstanding} sub="total owed" />
					<Stat label="Top product" value={week.topProducts[0]?.totalDisplay ?? "—"} sub={week.topProducts[0]?.name ?? ""} />
				</section>

				<section className="rounded-2xl border border-ink-3 bg-ink-2 p-5">
					<h2 className="text-[15px] font-semibold m-0 mb-1">TIn, Trowo Intelligence</h2>
					<p className="text-[13px] text-muted m-0">
						Click the robot button in the bottom-right corner to open the assistant. Ask
						&ldquo;Who owes me money?&rdquo;, then &ldquo;Send him a polite reminder.&rdquo;,
						then &ldquo;Why did my sales change this week?&rdquo;
					</p>
				</section>
			</div>
			<TinLauncher />
		</main>
	);
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
	return (
		<div className="rounded-2xl border border-ink-3 bg-ink-2 p-4">
			<p className="text-[11px] uppercase tracking-wide text-muted m-0">{label}</p>
			<p className="text-[22px] font-bold text-ghost m-0 my-1">{value}</p>
			<p className="text-[12px] text-muted m-0">{sub}</p>
		</div>
	);
}
