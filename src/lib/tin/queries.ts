/**
 * Tool data queries: debtors, sales comparison (rolling windows) and sales summary.
 */
import {
	buildDebtorsResult,
	buildSalesChangeCard,
	buildSalesSummaryCard,
	PRODUCT_MOVERS_CAP,
	QUIET_CUSTOMERS_CAP,
	TOP_PRODUCTS_CAP,
} from "./cards";
import { formatAmount, startOfTodayLagos, toMinor } from "./format";
import type { TinStore } from "./store";
import type {
	DebtorsCard,
	QuietCustomer,
	SalesChangeCard,
	SalesSummaryCard,
} from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

export function rollingWindows(period: "week" | "month", now: Date) {
	const days = period === "week" ? 7 : 30;
	const current = { from: new Date(now.getTime() - days * DAY_MS), to: now };
	const previous = {
		from: new Date(now.getTime() - 2 * days * DAY_MS),
		to: current.from,
	};
	return { current, previous };
}

export function summaryWindow(
	period: "today" | "week" | "month",
	now: Date,
): { from: Date; to: Date } {
	if (period === "today") {
		return { from: startOfTodayLagos(now), to: now };
	}
	const days = period === "week" ? 7 : 30;
	return { from: new Date(now.getTime() - days * DAY_MS), to: now };
}

export async function getDebtorsData(
	store: TinStore,
	businessId: string,
	now: Date,
): Promise<DebtorsCard | { count: 0; message: string }> {
	const rows = await store.getDebtors(businessId);
	// Pass all pending invoices so totalOutstanding/count cover them all;
	// buildDebtorsResult caps the item list at DEBTORS_CAP.
	return buildDebtorsResult(rows, now);
}

export async function getSalesComparisonData(
	store: TinStore,
	businessId: string,
	period: "week" | "month",
	now: Date,
): Promise<SalesChangeCard> {
	const { current, previous } = rollingWindows(period, now);

	const [currentOverview, previousOverview, currentProducts, previousProducts] =
		await Promise.all([
			store.getRevenueOverview(businessId, current),
			store.getRevenueOverview(businessId, previous),
			store.getProductSales(businessId, current),
			store.getProductSales(businessId, previous),
		]);

	const quietRows = await store.getQuietCustomers(
		businessId,
		current,
		previous,
		QUIET_CUSTOMERS_CAP,
	);

	const quietCustomers: QuietCustomer[] = quietRows.map((row) => ({
		customerId: row.customerId,
		name: row.name,
		lastOrderDate: row.lastOrderDate ? row.lastOrderDate.toISOString() : null,
		lastOrderAmountDisplay: formatAmount(row.lastOrderAmountMinor),
		previousPeriodTotalDisplay: formatAmount(row.totalMinor),
	}));

	const productMap = new Map<
		string,
		{
			productId: string | null;
			name: string;
			currentMinor: number;
			previousMinor: number;
		}
	>();
	for (const product of currentProducts) {
		const key = product.productId ?? `name:${product.name}`;
		productMap.set(key, {
			productId: product.productId,
			name: product.name,
			currentMinor: toMinor(product.total.toFixed(2)),
			previousMinor: 0,
		});
	}
	for (const product of previousProducts) {
		const key = product.productId ?? `name:${product.name}`;
		const existing = productMap.get(key);
		if (existing) {
			existing.previousMinor = toMinor(product.total.toFixed(2));
		} else {
			productMap.set(key, {
				productId: product.productId,
				name: product.name,
				currentMinor: 0,
				previousMinor: toMinor(product.total.toFixed(2)),
			});
		}
	}

	return buildSalesChangeCard({
		period,
		current: {
			totalMinor: toMinor(currentOverview.totalRevenue.toFixed(2)),
			orderCount: currentOverview.totalOrders,
		},
		previous: {
			totalMinor: toMinor(previousOverview.totalRevenue.toFixed(2)),
			orderCount: previousOverview.totalOrders,
		},
		productMovers: [...productMap.values()]
			.sort(
				(a, b) =>
					Math.abs(b.currentMinor - b.previousMinor) -
					Math.abs(a.currentMinor - a.previousMinor),
			)
			.slice(0, PRODUCT_MOVERS_CAP),
		quietCustomers,
	});
}

export async function getSalesSummaryData(
	store: TinStore,
	businessId: string,
	period: "today" | "week" | "month",
	now: Date,
): Promise<SalesSummaryCard> {
	const range = summaryWindow(period, now);
	const [overview, products] = await Promise.all([
		store.getRevenueOverview(businessId, range),
		store.getTopProducts(businessId, range, TOP_PRODUCTS_CAP),
	]);

	return buildSalesSummaryCard({
		period,
		totalMinor: toMinor(overview.totalRevenue.toFixed(2)),
		orderCount: overview.totalOrders,
		topProducts: products.map((product) => ({
			name: product.name,
			revenueMinor: toMinor(product.revenue.toFixed(2)),
			quantity: product.unitsSold,
		})),
	});
}
