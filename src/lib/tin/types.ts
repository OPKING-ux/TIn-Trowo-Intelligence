/**
 * TIn wire types — shared by the agent, the API routes and the chat UI.
 * Money is always shown through the pre-formatted `...Display` strings.
 */

export type DebtorItem = {
	invoiceId: string;
	invoiceNumber: string;
	customerId: string;
	customerName: string;
	amount: number;
	amountDisplay: string;
	dueDate: string | null;
	daysOverdue: number | null;
	hasEmail: boolean;
};

export type DebtorsCard = {
	type: "debtors";
	title: string;
	totalOutstanding: number;
	totalOutstandingDisplay: string;
	count: number;
	items: DebtorItem[];
};

export type DraftCard = {
	type: "draft";
	actionId: string;
	status: string;
	actionType: "payment_reminder";
	channel: "email";
	customerName: string;
	recipientEmail: string;
	invoiceId: string;
	invoiceNumber: string;
	amountDisplay: string;
	subject: string;
	draftText: string;
	canApprove: boolean;
};

export type SalesWindow = {
	label: string;
	total: number;
	totalDisplay: string;
	orderCount: number;
};

export type ProductMover = {
	productId: string;
	name: string;
	currentDisplay: string;
	previousDisplay: string;
	changeDisplay: string;
	direction: "up" | "down" | "flat";
};

export type QuietCustomer = {
	customerId: string;
	name: string;
	lastOrderDate: string | null;
	lastOrderAmountDisplay: string;
	previousPeriodTotalDisplay: string;
};

export type SalesChangeCard = {
	type: "sales_change";
	period: "week" | "month";
	title: string;
	current: SalesWindow;
	previous: SalesWindow;
	changePercent: number | null;
	direction: "up" | "down" | "flat";
	productMovers: ProductMover[];
	quietCustomers: QuietCustomer[];
};

export type SalesSummaryCard = {
	type: "sales_summary";
	period: "today" | "week" | "month";
	totalDisplay: string;
	orderCount: number;
	topProducts: {
		name: string;
		totalDisplay: string;
		quantity: number;
	}[];
};

export type TinCard =
	| DebtorsCard
	| DraftCard
	| SalesChangeCard
	| SalesSummaryCard;

export type TinActionDto = {
	id: string;
	actionType: string;
	channel: string;
	status: string;
	customerName: string;
	recipientEmail: string;
	invoiceNumber: string;
	amountDisplay: string;
	subject: string;
	finalText: string | null;
	approvedByName: string | null;
	approvedAt: string | null;
	sentAt: string | null;
	createdAt: string;
};

export type TinActionRow = {
	id: string;
	businessId: string;
	conversationId: string | null;
	messageId: string | null;
	type: string;
	customerId: string;
	invoiceId: string;
	channel: string;
	recipientEmail: string;
	subject: string;
	draftText: string;
	finalText: string | null;
	status: string;
	approvedByUserId: string | null;
	approvedAt: Date | null;
	sentAt: Date | null;
	cancelledAt: Date | null;
	lastError: string | null;
	createdAt: Date;
	updatedAt: Date;
};

export type ActionContext = {
	customerName: string;
	invoiceNumber: string;
	amountDisplay: string;
	invoicePublicId: string | null;
	approvedByName: string | null;
};

export type ConversationRow = {
	id: string;
	businessId: string;
	userId: string;
	title: string | null;
	status: string;
	createdAt: Date;
	updatedAt: Date;
};

export type MessageRow = {
	id: string;
	conversationId: string;
	role: "user" | "assistant" | "system";
	content: string;
	cards: TinCard[] | null;
	createdAt: Date;
};

export type NewActionInput = {
	businessId: string;
	conversationId: string | null;
	messageId: string | null;
	customerId: string;
	invoiceId: string;
	recipientEmail: string;
	subject: string;
	draftText: string;
};

export type DebtorInvoiceRow = {
	invoiceId: string;
	invoiceNumber: string;
	customerId: string | null;
	customerName: string;
	customerEmail: string | null;
	amountDueMinor: number;
	currency: string;
	dueDate: Date | null;
};

export type ProductSalesRow = {
	productId: string | null;
	name: string;
	total: number;
};

export type CustomerSalesRow = {
	customerId: string;
	name: string;
	totalMinor: number;
	lastOrderDate: Date | null;
	lastOrderAmountMinor: number;
};

export type RevenueOverviewLike = {
	totalRevenue: number;
	totalOrders: number;
};

export type TopProductLike = {
	name: string;
	revenue: number;
	unitsSold: number;
};

/* ---------- UI wire types (same JSON shapes, used by components) ---------- */

export type TinMessageRole = "user" | "assistant";

export type TinDebtorItem = DebtorItem;
export type TinDebtorsCard = DebtorsCard;
export type TinSalesChangeCard = SalesChangeCard;
export type TinSalesSummaryCard = SalesSummaryCard;
export type TinDraftStatus = "drafted" | "sending" | "sent" | "cancelled";
export type TinDraftCard = DraftCard;


export type TinMessage = {
	id: string;
	role: TinMessageRole;
	content: string;
	cards: TinCard[] | null;
	createdAt: string;
};

export type TinChatResponse = {
	conversationId: string;
	message: TinMessage;
};

export type TinMessagesResponse = {
	conversationId: string | null;
	messages: TinMessage[];
};

export type TinActionStatus = "drafted" | "sending" | "sent" | "cancelled";

export type TinAction = {
	id: string;
	actionType: "payment_reminder";
	channel: "email";
	status: TinActionStatus;
	customerName: string;
	recipientEmail: string;
	invoiceNumber: string;
	amountDisplay: string;
	subject: string;
	finalText: string | null;
	approvedByName: string | null;
	approvedAt: string | null;
	sentAt: string | null;
	createdAt: string;
};

export type TinActionsResponse = {
	actions: TinAction[];
	nextCursor: string | null;
};

export type TinActionResult = {
	action: TinAction;
};
