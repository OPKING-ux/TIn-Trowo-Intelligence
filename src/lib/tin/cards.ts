/**
 * Pure card builders for the TIn agent: turn tool data into card JSON shapes.
 */
import {
	daysOverdue,
	formatAmount,
	formatChange,
	formatDueDate,
} from "./format";
import type {
	DebtorInvoiceRow,
	DebtorsCard,
	DraftCard,
	QuietCustomer,
	SalesChangeCard,
	SalesSummaryCard,
	TinCard,
} from "./types";

export const DEBTORS_CAP = 10;
export const PRODUCT_MOVERS_CAP = 5;
export const QUIET_CUSTOMERS_CAP = 5;
export const TOP_PRODUCTS_CAP = 5;

export function buildDebtorsResult(
	debtors: DebtorInvoiceRow[],
	now: Date = new Date(),
): DebtorsCard | { count: 0; message: string } {
	if (debtors.length === 0) {
		return { count: 0, message: "You have no unpaid invoices." };
	}
	const sorted = [...debtors].sort(
		(a, b) => b.amountDueMinor - a.amountDueMinor,
	);
	const totalMinor = sorted.reduce((sum, d) => sum + d.amountDueMinor, 0);
	const currency = sorted[0]?.currency ?? "NGN";
	const items = sorted.slice(0, DEBTORS_CAP).map((debtor) => ({
		invoiceId: debtor.invoiceId,
		invoiceNumber: debtor.invoiceNumber,
		customerId: debtor.customerId ?? "",
		customerName: debtor.customerName,
		amount: debtor.amountDueMinor,
		amountDisplay: formatAmount(debtor.amountDueMinor, debtor.currency),
		dueDate: debtor.dueDate ? debtor.dueDate.toISOString() : null,
		daysOverdue: daysOverdue(debtor.dueDate, now),
		hasEmail: Boolean(debtor.customerEmail),
	}));

	return {
		type: "debtors",
		title: "Unpaid invoices",
		totalOutstanding: totalMinor,
		totalOutstandingDisplay: formatAmount(totalMinor, currency),
		count: sorted.length,
		items,
	};
}

export function buildReminderDraftText(input: {
	customerName: string;
	invoiceNumber: string;
	amountDisplay: string;
	dueDate: Date | null;
	daysOverdue: number | null;
	overdueAsOf: Date;
	tone: "polite" | "firm";
}): string {
	const {
		customerName,
		invoiceNumber,
		amountDisplay,
		dueDate,
		daysOverdue: overdue,
		overdueAsOf,
		tone,
	} = input;

	let invoiceLine: string;
	if (dueDate && overdue !== null && overdue > 0) {
		const dayWord = overdue === 1 ? "day" : "days";
		invoiceLine = `invoice ${invoiceNumber} for ${amountDisplay} was due on ${formatDueDate(dueDate)} and is now ${overdue} ${dayWord} overdue.`;
	} else if (dueDate && overdue === 0) {
		invoiceLine = `invoice ${invoiceNumber} for ${amountDisplay} is due on ${formatDueDate(dueDate)}.`;
	} else {
		invoiceLine = `invoice ${invoiceNumber} for ${amountDisplay} is still outstanding.`;
	}
	void overdueAsOf;

	if (tone === "firm") {
		return `Hello ${customerName},\n\nThis is a reminder that ${invoiceLine}\n\nPlease arrange payment using the link below as soon as possible.\n\nThank you.`;
	}

	return `Hello ${customerName},\n\nI hope you are well. This is a friendly reminder that ${invoiceLine}\n\nYou can pay using the link below. If you have already paid, please ignore this message.\n\nThank you.`;
}

export function buildReminderSubject(invoiceNumber: string): string {
	return `Reminder: invoice ${invoiceNumber}`;
}

export function buildDraftCard(input: {
	actionId: string;
	status: string;
	customerName: string;
	recipientEmail: string;
	invoiceId: string;
	invoiceNumber: string;
	amountDisplay: string;
	subject: string;
	draftText: string;
}): DraftCard {
	return {
		type: "draft",
		actionId: input.actionId,
		status: input.status,
		actionType: "payment_reminder",
		channel: "email",
		customerName: input.customerName,
		recipientEmail: input.recipientEmail,
		invoiceId: input.invoiceId,
		invoiceNumber: input.invoiceNumber,
		amountDisplay: input.amountDisplay,
		subject: input.subject,
		draftText: input.draftText,
		canApprove: input.status === "drafted",
	};
}

export function changePercent(
	current: number,
	previous: number,
): number | null {
	if (previous === 0) return null;
	return Math.round(((current - previous) / previous) * 100);
}

export function directionOf(
	current: number,
	previous: number,
): "up" | "down" | "flat" {
	if (current > previous) return "up";
	if (current < previous) return "down";
	return "flat";
}

export function buildSalesChangeCard(input: {
	period: "week" | "month";
	currency?: string;
	current: { totalMinor: number; orderCount: number };
	previous: { totalMinor: number; orderCount: number };
	productMovers: {
		productId: string | null;
		name: string;
		currentMinor: number;
		previousMinor: number;
	}[];
	quietCustomers: QuietCustomer[];
}): SalesChangeCard {
	const currency = input.currency ?? "NGN";
	const days = input.period === "week" ? 7 : 30;
	const label =
		input.period === "week"
			? { current: "Last 7 days", previous: "Previous 7 days" }
			: { current: "Last 30 days", previous: "Previous 30 days" };

	const movers = input.productMovers
		.map((mover) => {
			const delta = mover.currentMinor - mover.previousMinor;
			return {
				productId: mover.productId ?? "",
				name: mover.name,
				currentDisplay: formatAmount(mover.currentMinor, currency),
				previousDisplay: formatAmount(mover.previousMinor, currency),
				changeDisplay: formatChange(delta, currency),
				direction: directionOf(mover.currentMinor, mover.previousMinor),
				delta,
			};
		})
		.filter((mover) => mover.delta !== 0)
		.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
		.slice(0, PRODUCT_MOVERS_CAP)
		.map(({ delta: _delta, ...mover }) => mover);

	return {
		type: "sales_change",
		period: input.period,
		title: `Sales: last ${days} days vs the ${days} days before`,
		current: {
			label: label.current,
			total: input.current.totalMinor,
			totalDisplay: formatAmount(input.current.totalMinor, currency),
			orderCount: input.current.orderCount,
		},
		previous: {
			label: label.previous,
			total: input.previous.totalMinor,
			totalDisplay: formatAmount(input.previous.totalMinor, currency),
			orderCount: input.previous.orderCount,
		},
		changePercent: changePercent(
			input.current.totalMinor,
			input.previous.totalMinor,
		),
		direction: directionOf(input.current.totalMinor, input.previous.totalMinor),
		productMovers: movers,
		quietCustomers: input.quietCustomers.slice(0, QUIET_CUSTOMERS_CAP),
	};
}

export function buildSalesSummaryCard(input: {
	period: "today" | "week" | "month";
	currency?: string;
	totalMinor: number;
	orderCount: number;
	topProducts: { name: string; revenueMinor: number; quantity: number }[];
}): SalesSummaryCard {
	const currency = input.currency ?? "NGN";
	return {
		type: "sales_summary",
		period: input.period,
		totalDisplay: formatAmount(input.totalMinor, currency),
		orderCount: input.orderCount,
		topProducts: input.topProducts
			.slice(0, TOP_PRODUCTS_CAP)
			.map((product) => ({
				name: product.name,
				totalDisplay: formatAmount(product.revenueMinor, currency),
				quantity: product.quantity,
			})),
	};
}

export const CARD_TYPES = new Set([
	"debtors",
	"draft",
	"sales_change",
	"sales_summary",
]);

export function isTinCard(value: unknown): value is TinCard {
	if (typeof value !== "object" || value === null) return false;
	const type = (value as { type?: unknown }).type;
	return typeof type === "string" && CARD_TYPES.has(type);
}

/** One compact line per card so the model can resolve "him" / "that customer". */
export function cardSummaryLine(cards: TinCard[]): string | null {
	const lines: string[] = [];
	for (const card of cards) {
		if (card.type === "debtors") {
			const parts = card.items.map(
				(item) =>
					`${item.invoiceNumber} invoiceId=${item.invoiceId} customer=${item.customerName} amount=${item.amountDisplay}`,
			);
			lines.push(`[cards: debtors: ${parts.join("; ")}]`);
		} else if (card.type === "draft") {
			lines.push(
				`[cards: draft: actionId=${card.actionId} invoice=${card.invoiceNumber} customer=${card.customerName} amount=${card.amountDisplay} status=${card.status}]`,
			);
		} else if (card.type === "sales_change") {
			lines.push(
				`[cards: sales_change: period=${card.period} current=${card.current.totalDisplay} previous=${card.previous.totalDisplay} change=${card.changePercent === null ? "n/a" : `${card.changePercent}%`}]`,
			);
		} else if (card.type === "sales_summary") {
			lines.push(
				`[cards: sales_summary: period=${card.period} total=${card.totalDisplay} orders=${card.orderCount}]`,
			);
		}
	}
	return lines.length > 0 ? lines.join("\n") : null;
}
