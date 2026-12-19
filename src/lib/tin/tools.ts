/**
 * The four tools exposed to the model (getDebtors, createReminderDraft,
 * getSalesComparison, getSalesSummary). None can send; businessId comes from a closure.
 */
import { tool } from "ai";
import { z } from "zod";
import {
	buildDraftCard,
	buildReminderDraftText,
	buildReminderSubject,
} from "./cards";
import { daysOverdue, formatAmount } from "./format";
import {
	getDebtorsData,
	getSalesComparisonData,
	getSalesSummaryData,
} from "./queries";
import type { TinStore } from "./store";
import type {
	DebtorsCard,
	DraftCard,
	SalesChangeCard,
	SalesSummaryCard,
} from "./types";

export const TIN_TOOL_NAMES = [
	"getDebtors",
	"createReminderDraft",
	"getSalesComparison",
	"getSalesSummary",
] as const;

export type TinToolName = (typeof TIN_TOOL_NAMES)[number];

export type TinToolContext = {
	businessId: string;
	conversationId: string | null;
	messageId: string | null;
	now?: Date;
};

export type TinToolResult =
	| DebtorsCard
	| DraftCard
	| SalesChangeCard
	| SalesSummaryCard
	| { count: 0; message: string }
	| { error: string };

const getDebtorsInput = z.object({});
const createReminderDraftInput = z.object({
	invoiceId: z.string().optional().describe("The invoice to remind about"),
	customerId: z
		.string()
		.optional()
		.describe(
			"Use this customer's oldest unpaid invoice when invoiceId is not given",
		),
	tone: z
		.enum(["polite", "firm"])
		.optional()
		.describe("Tone of the reminder; default polite"),
});
const salesComparisonInput = z.object({
	period: z.enum(["week", "month"]).describe("Rolling comparison window"),
});
const salesSummaryInput = z.object({
	period: z.enum(["today", "week", "month"]).describe("Summary period"),
});

/** Performs the read/draft work behind the tools without touching the AI SDK. */
export async function runCreateReminderDraft(
	store: TinStore,
	context: TinToolContext,
	input: { invoiceId?: string; customerId?: string; tone?: "polite" | "firm" },
): Promise<DraftCard | { error: string }> {
	if (!input.invoiceId && !input.customerId) {
		return { error: "NOT_FOUND" };
	}
	const invoice = await store.findInvoiceForReminder(context.businessId, {
		invoiceId: input.invoiceId,
		customerId: input.customerId,
	});
	if (!invoice) {
		return { error: "NOT_FOUND" };
	}
	if (!invoice.customerEmail) {
		return { error: "NO_EMAIL" };
	}
	if (!invoice.customerId) {
		return { error: "NOT_FOUND" };
	}

	const now = context.now ?? new Date();
	const overdue = daysOverdue(invoice.dueDate, now);
	const amountDisplay = formatAmount(invoice.amountDueMinor, invoice.currency);
	const subject = buildReminderSubject(invoice.invoiceNumber);
	const draftText = buildReminderDraftText({
		customerName: invoice.customerName,
		invoiceNumber: invoice.invoiceNumber,
		amountDisplay,
		dueDate: invoice.dueDate,
		daysOverdue: overdue,
		overdueAsOf: now,
		tone: input.tone ?? "polite",
	});

	const action = await store.insertAction({
		businessId: context.businessId,
		conversationId: context.conversationId,
		messageId: context.messageId,
		customerId: invoice.customerId,
		invoiceId: invoice.invoiceId,
		recipientEmail: invoice.customerEmail,
		subject,
		draftText,
	});

	return buildDraftCard({
		actionId: action.id,
		status: action.status,
		customerName: invoice.customerName,
		recipientEmail: action.recipientEmail,
		invoiceId: invoice.invoiceId,
		invoiceNumber: invoice.invoiceNumber,
		amountDisplay,
		subject,
		draftText,
	});
}

/**
 * Builds the four tools exposed to the model. There is deliberately no
 * send/approve/delete/edit tool; businessId comes only from this closure.
 */
export function buildTinTools(store: TinStore, context: TinToolContext) {
	const now = context.now ?? new Date();

	return {
		getDebtors: tool({
			description:
				"List unpaid customer invoices (debtors) with amounts and days overdue.",
			inputSchema: getDebtorsInput,
			execute: async () => {
				return getDebtorsData(store, context.businessId, now);
			},
		}),
		createReminderDraft: tool({
			description:
				"Draft a payment reminder email for one unpaid invoice (by invoiceId, or the customer's oldest unpaid invoice by customerId). Saves a draft only; nothing is sent.",
			inputSchema: createReminderDraftInput,
			execute: async (input) => {
				return runCreateReminderDraft(store, { ...context, now }, input);
			},
		}),
		getSalesComparison: tool({
			description:
				"Compare sales totals and orders for the last 7 or 30 days against the previous window, including products that moved and quiet customers.",
			inputSchema: salesComparisonInput,
			execute: async (input) => {
				return getSalesComparisonData(
					store,
					context.businessId,
					input.period,
					now,
				);
			},
		}),
		getSalesSummary: tool({
			description:
				"Get sales total, order count and top products for today, the last 7 days, or the last 30 days.",
			inputSchema: salesSummaryInput,
			execute: async (input) => {
				return getSalesSummaryData(
					store,
					context.businessId,
					input.period,
					now,
				);
			},
		}),
	};
}

export type TinTools = ReturnType<typeof buildTinTools>;
