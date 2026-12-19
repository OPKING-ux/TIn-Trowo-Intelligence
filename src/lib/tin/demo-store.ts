/**
 * In-memory demo store implementing TinStore against demo/seed.json.
 * One demo business; state resets when the server restarts.
 */
import seed from "../../../demo/seed.json";
import { TIN_TIMEZONE, formatAmount, toMinor } from "./format";
import type { TinStore, DateWindow, ActionListRow } from "./store";
import type {
	ActionContext,
	ConversationRow,
	CustomerSalesRow,
	DebtorInvoiceRow,
	MessageRow,
	NewActionInput,
	ProductSalesRow,
	RevenueOverviewLike,
	TinActionRow,
	TinCard,
	TopProductLike,
} from "./types";

export const DEMO_BUSINESS_ID = "demo-business";
const DEMO_USER_ID = "demo-user";
const DEMO_USER_NAME = "Aisha";

const DAY_MS = 24 * 60 * 60 * 1000;

type SeedProduct = (typeof seed.products)[number];
type SeedCustomer = (typeof seed.customers)[number];
type SeedOrder = { slug: string; daysAgo: number; items: Record<string, number | undefined> };

type DemoOrder = {
	id: string;
	customerId: string;
	customerSlug: string;
	createdAt: Date;
	items: { productId: string; name: string; quantity: number; lineTotalNaira: number }[];
	totalNaira: number;
};

function customerId(slug: string) {
	return `cust_${slug}`;
}

/** Lagos midnight `days` days before `now` — keeps calendar-day math exact. */
function lagosMidnightDaysAgo(now: Date, days: number): Date {
	const key = new Intl.DateTimeFormat("en-CA", {
		timeZone: TIN_TIMEZONE,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).format(now);
	const [y, m, d] = key.split("-").map(Number);
	const base = Date.UTC(y, m - 1, d) - 1 * 60 * 60 * 1000; // Lagos is UTC+1
	return new Date(base - days * DAY_MS);
}

function buildOrders(now: Date): DemoOrder[] {
	const productByKey = new Map<string, SeedProduct>(
		seed.products.map((p) => [p.key, p]),
	);
	const all: SeedOrder[] = [
		...seed.currentWindowOrders,
		...seed.previousWindowOrders,
		...seed.olderOrders,
	];
	return all.map((order, index) => {
		const items = Object.entries(order.items)
			.filter(([, qty]) => typeof qty === "number")
			.map(([key, qty]) => {
			const product = productByKey.get(key);
			if (!product) throw new Error(`Unknown demo product: ${key}`);
			return {
				productId: `prod_${product.key}`,
				name: product.name,
				quantity: qty as number,
				lineTotalNaira: product.price * (qty as number),
			};
		});
		return {
			id: `ord_${String(index + 1).padStart(3, "0")}`,
			customerId: customerId(order.slug),
			customerSlug: order.slug,
			createdAt: new Date(now.getTime() - order.daysAgo * DAY_MS),
			items,
			totalNaira: items.reduce((sum, item) => sum + item.lineTotalNaira, 0),
		};
	});
}

function customerName(customer: SeedCustomer) {
	return `${customer.firstName} ${customer.lastName}`;
}

export function createDemoStore(options?: { now?: Date }): TinStore {
	const anchorNow = options?.now ?? new Date();
	const orders = buildOrders(anchorNow);
	const customersBySlug = new Map<string, SeedCustomer>(
		seed.customers.map((c) => [c.slug, c]),
	);

	// Unpaid invoices, one per debtor in the seed.
	const debtors: DebtorInvoiceRow[] = seed.debtors.map((d, i) => {
		const customer = customersBySlug.get(d.slug);
		if (!customer) throw new Error(`Unknown debtor customer: ${d.slug}`);
		return {
			invoiceId: `inv_00${41 + i}`,
			invoiceNumber: `INV-00${41 + i}`,
			customerId: customerId(customer.slug),
			customerName: customerName(customer),
			customerEmail: customer.email,
			amountDueMinor: toMinor(d.amount),
			currency: seed.business.currency,
			dueDate: lagosMidnightDaysAgo(anchorNow, d.daysOverdue),
		};
	});

	// Mutable demo state for drafts, conversations and messages.
	const actions = new Map<string, TinActionRow>();
	const conversations = new Map<string, ConversationRow>();
	const messages = new Map<string, MessageRow[]>();
	let actionCounter = 0;
	let conversationCounter = 0;
	let messageCounter = 0;

	const findCustomer = (id: string) =>
		seed.customers.find((c) => customerId(c.slug) === id);

	const buildContext = (action: TinActionRow): ActionContext => {
		const invoice = debtors.find((d) => d.invoiceId === action.invoiceId);
		return {
			customerName: invoice?.customerName ?? "Customer",
			invoiceNumber: invoice?.invoiceNumber ?? "",
			amountDisplay: invoice
				? formatAmount(invoice.amountDueMinor, invoice.currency)
				: "0",
			invoicePublicId: invoice?.invoiceId ?? null,
			approvedByName: action.approvedByUserId ? DEMO_USER_NAME : null,
		};
	};

	const sumOrders = (inWindow: (o: DemoOrder) => boolean) => {
		const list = orders.filter(inWindow);
		return {
			totalRevenue: list.reduce((sum, o) => sum + o.totalNaira, 0),
			totalOrders: list.length,
			list,
		};
	};

	const inRange = (date: Date, range: DateWindow) =>
		date >= range.from && date < range.to;

	return {
		async getBusinessName() {
			return seed.business.name;
		},

		async getDebtors() {
			return [...debtors].sort((a, b) => b.amountDueMinor - a.amountDueMinor);
		},

		async findInvoiceForReminder(_businessId, input) {
			if (input.invoiceId) {
				return debtors.find((d) => d.invoiceId === input.invoiceId) ?? null;
			}
			if (input.customerId) {
				return (
					debtors
						.filter((d) => d.customerId === input.customerId)
						.sort(
							(a, b) =>
								(a.dueDate?.getTime() ?? 0) - (b.dueDate?.getTime() ?? 0),
						)[0] ?? null
				);
			}
			return null;
		},

		async insertAction(input: NewActionInput) {
			actionCounter += 1;
			const now = new Date();
			const row: TinActionRow = {
				id: `act_${String(actionCounter).padStart(4, "0")}`,
				businessId: input.businessId,
				conversationId: input.conversationId,
				messageId: input.messageId,
				type: "payment_reminder",
				customerId: input.customerId,
				invoiceId: input.invoiceId,
				channel: "email",
				recipientEmail: input.recipientEmail,
				subject: input.subject,
				draftText: input.draftText,
				finalText: null,
				status: "drafted",
				approvedByUserId: null,
				approvedAt: null,
				sentAt: null,
				cancelledAt: null,
				lastError: null,
				createdAt: now,
				updatedAt: now,
			};
			actions.set(row.id, row);
			return row;
		},

		async getActionForBusiness(businessId, actionId) {
			const row = actions.get(actionId);
			return row && row.businessId === businessId ? row : null;
		},

		async getActionContext(_businessId, action) {
			return buildContext(action);
		},

		async markActionSending(businessId, actionId) {
			const row = actions.get(actionId);
			if (!row || row.businessId !== businessId || row.status !== "drafted") {
				return null;
			}
			row.status = "sending";
			row.updatedAt = new Date();
			return { ...row };
		},

		async markActionSent(businessId, actionId, input) {
			const row = actions.get(actionId);
			if (!row || row.businessId !== businessId) return;
			row.status = "sent";
			row.finalText = input.finalText;
			row.approvedByUserId = input.approvedByUserId;
			row.approvedAt = input.approvedAt;
			row.sentAt = input.sentAt;
			row.lastError = null;
			row.updatedAt = new Date();
		},

		async markActionSendFailed(businessId, actionId, lastError) {
			const row = actions.get(actionId);
			if (!row || row.businessId !== businessId) return;
			row.status = "drafted";
			row.lastError = lastError;
			row.updatedAt = new Date();
		},

		async markActionCancelled(businessId, actionId) {
			const row = actions.get(actionId);
			if (!row || row.businessId !== businessId) return null;
			if (row.status !== "drafted") return null;
			row.status = "cancelled";
			row.cancelledAt = new Date();
			row.updatedAt = new Date();
			return { ...row };
		},

		async recordAudit() {
			// Demo mode: no persistent audit table.
		},

		async getActionsByIds(businessId, ids) {
			return ids
				.map((id) => actions.get(id))
				.filter((row): row is TinActionRow => !!row && row.businessId === businessId);
		},

		async listActions(businessId, { limit, cursor }) {
			const rows: ActionListRow[] = [...actions.values()]
				.filter((row) => row.businessId === businessId)
				.filter((row) => {
					if (!cursor) return true;
					if (row.createdAt.getTime() < cursor.createdAt.getTime()) return true;
					return (
						row.createdAt.getTime() === cursor.createdAt.getTime() &&
						row.id < cursor.id
					);
				})
				.sort((a, b) => {
					const diff = b.createdAt.getTime() - a.createdAt.getTime();
					return diff !== 0 ? diff : b.id.localeCompare(a.id);
				})
				.slice(0, limit + 1)
				.map((action) => ({ action, context: buildContext(action) }));
			return rows;
		},

		async getUserDisplayName() {
			return DEMO_USER_NAME;
		},

		async getLatestConversation(businessId, userId) {
			const list = [...conversations.values()].filter(
				(c) => c.businessId === businessId && c.userId === userId,
			);
			list.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
			return list[0] ?? null;
		},

		async getConversationForBusiness(businessId, conversationId) {
			const row = conversations.get(conversationId);
			return row && row.businessId === businessId ? row : null;
		},

		async createConversation(businessId, userId, title) {
			conversationCounter += 1;
			const now = new Date();
			const row: ConversationRow = {
				id: `conv_${String(conversationCounter).padStart(4, "0")}`,
				businessId,
				userId,
				title,
				status: "active",
				createdAt: now,
				updatedAt: now,
			};
			conversations.set(row.id, row);
			messages.set(row.id, []);
			return row;
		},

		async insertMessage(input) {
			messageCounter += 1;
			const row: MessageRow = {
				id: `msg_${String(messageCounter).padStart(4, "0")}`,
				conversationId: input.conversationId,
				role: input.role,
				content: input.content,
				cards: input.cards,
				createdAt: new Date(),
			};
			const list = messages.get(input.conversationId) ?? [];
			list.push(row);
			messages.set(input.conversationId, list);
			return row;
		},

		async touchConversation(conversationId) {
			const row = conversations.get(conversationId);
			if (row) row.updatedAt = new Date();
		},

		async getRecentMessages(conversationId, limit) {
			const list = messages.get(conversationId) ?? [];
			return list.slice(-limit);
		},

		async getMessages(conversationId, limit) {
			const list = messages.get(conversationId) ?? [];
			return list.slice(-limit);
		},

		async getRevenueOverview(_businessId, range) {
			const { totalRevenue, totalOrders } = sumOrders((o) =>
				inRange(o.createdAt, range),
			);
			return { totalRevenue, totalOrders } satisfies RevenueOverviewLike;
		},

		async getProductSales(_businessId, range) {
			const totals = new Map<string, ProductSalesRow>();
			for (const order of orders) {
				if (!inRange(order.createdAt, range)) continue;
				for (const item of order.items) {
					const existing = totals.get(item.productId);
					if (existing) {
						existing.total += item.lineTotalNaira;
					} else {
						totals.set(item.productId, {
							productId: item.productId,
							name: item.name,
							total: item.lineTotalNaira,
						});
					}
				}
			}
			return [...totals.values()];
		},

		async getQuietCustomers(_businessId, current, previous, limit) {
			const prevTotals = new Map<string, { total: number; last: DemoOrder | null }>();
			const hasCurrent = new Set<string>();
			for (const order of orders) {
				if (inRange(order.createdAt, current)) {
					hasCurrent.add(order.customerId);
					continue;
				}
				if (inRange(order.createdAt, previous)) {
					const entry = prevTotals.get(order.customerId) ?? {
						total: 0,
						last: null,
					};
					entry.total += order.totalNaira;
					if (!entry.last || order.createdAt > entry.last.createdAt) {
						entry.last = order;
					}
					prevTotals.set(order.customerId, entry);
				}
			}
			const rows: CustomerSalesRow[] = [];
			for (const [custId, entry] of prevTotals) {
				if (hasCurrent.has(custId) || entry.total <= 0) continue;
				const customer = findCustomer(custId);
				rows.push({
					customerId: custId,
					name: customer ? customerName(customer) : "Customer",
					totalMinor: toMinor(entry.total),
					lastOrderDate: entry.last?.createdAt ?? null,
					lastOrderAmountMinor: toMinor(entry.last?.totalNaira ?? 0),
				});
			}
			return rows
				.sort((a, b) => b.totalMinor - a.totalMinor)
				.slice(0, limit);
		},

		async getTopProducts(_businessId, range, limit) {
			const totals = new Map<
				string,
				{ name: string; revenue: number; unitsSold: number }
			>();
			for (const order of orders) {
				if (!inRange(order.createdAt, range)) continue;
				for (const item of order.items) {
					const entry = totals.get(item.name) ?? {
						name: item.name,
						revenue: 0,
						unitsSold: 0,
					};
					entry.revenue += item.lineTotalNaira;
					entry.unitsSold += item.quantity;
					totals.set(item.name, entry);
				}
			}
			return [...totals.values()]
				.sort((a, b) => b.revenue - a.revenue)
				.slice(0, limit) satisfies TopProductLike[];
		},
	};
}

// One shared store per server process so chat/history/actions stay consistent.
let singleton: TinStore | null = null;

export function getDemoStore(): TinStore {
	if (!singleton) singleton = createDemoStore();
	return singleton;
}
