/**
 * The data-access interface the TIn agent needs. The demo build implements it
 * against demo/seed.json in ./demo-store.ts; a production build would back it
 * with the real Trowo database.
 */
import { z } from "zod";
import { formatAmount, toMinor } from "./format";
import type {
	ActionContext,
	ConversationRow,
	DebtorInvoiceRow,
	MessageRow,
	NewActionInput,
	ProductSalesRow,
	TinActionDto,
	TinActionRow,
	TinCard,
	CustomerSalesRow,
	RevenueOverviewLike,
	TopProductLike,
} from "./types";

export type DateWindow = { from: Date; to: Date };

export type ActionListRow = {
	action: TinActionRow;
	context: ActionContext;
};

export interface TinStore {
	getBusinessName(businessId: string): Promise<string | null>;

	getDebtors(businessId: string): Promise<DebtorInvoiceRow[]>;
	findInvoiceForReminder(
		businessId: string,
		input: { invoiceId?: string; customerId?: string },
	): Promise<DebtorInvoiceRow | null>;

	insertAction(input: NewActionInput): Promise<TinActionRow>;
	getActionForBusiness(
		businessId: string,
		actionId: string,
	): Promise<TinActionRow | null>;
	getActionContext(
		businessId: string,
		action: TinActionRow,
	): Promise<ActionContext>;
	markActionSending(
		businessId: string,
		actionId: string,
	): Promise<TinActionRow | null>;
	markActionSent(
		businessId: string,
		actionId: string,
		input: {
			finalText: string;
			approvedByUserId: string;
			approvedAt: Date;
			sentAt: Date;
		},
	): Promise<void>;
	markActionSendFailed(
		businessId: string,
		actionId: string,
		lastError: string,
	): Promise<void>;
	markActionCancelled(
		businessId: string,
		actionId: string,
		userId: string,
	): Promise<TinActionRow | null>;
	recordAudit(row: {
		businessId: string;
		actorUserId: string;
		action: string;
		entity: string;
		entityId: string;
		metadata: Record<string, unknown>;
	}): Promise<void>;
	getActionsByIds(businessId: string, ids: string[]): Promise<TinActionRow[]>;
	listActions(
		businessId: string,
		options: { limit: number; cursor?: { createdAt: Date; id: string } },
	): Promise<ActionListRow[]>;
	getUserDisplayName(userId: string): Promise<string | null>;

	getLatestConversation(
		businessId: string,
		userId: string,
	): Promise<ConversationRow | null>;
	getConversationForBusiness(
		businessId: string,
		conversationId: string,
	): Promise<ConversationRow | null>;
	createConversation(
		businessId: string,
		userId: string,
		title: string,
	): Promise<ConversationRow>;
	insertMessage(input: {
		conversationId: string;
		role: "user" | "assistant";
		content: string;
		cards: TinCard[] | null;
	}): Promise<MessageRow>;
	touchConversation(conversationId: string): Promise<void>;
	/** Last `limit` messages in chronological order (oldest first). */
	getRecentMessages(
		conversationId: string,
		limit: number,
	): Promise<MessageRow[]>;
	/** Oldest-first history, capped to the most recent `limit` messages. */
	getMessages(conversationId: string, limit: number): Promise<MessageRow[]>;

	getRevenueOverview(
		businessId: string,
		range: DateWindow,
	): Promise<RevenueOverviewLike>;
	getProductSales(
		businessId: string,
		range: DateWindow,
	): Promise<ProductSalesRow[]>;
	getQuietCustomers(
		businessId: string,
		current: DateWindow,
		previous: DateWindow,
		limit: number,
	): Promise<CustomerSalesRow[]>;
	getTopProducts(
		businessId: string,
		range: DateWindow,
		limit: number,
	): Promise<TopProductLike[]>;
}

export const ActionCursorSchema = z.object({
	createdAt: z.string(),
	id: z.string(),
});

export function nairaToMinor(amountNaira: string | number, currency = "NGN") {
	return toMinor(amountNaira, currency);
}

export function actionToDto(
	action: TinActionRow,
	context: ActionContext,
): TinActionDto {
	return {
		id: action.id,
		actionType: action.type,
		channel: action.channel,
		status: action.status,
		customerName: context.customerName,
		recipientEmail: action.recipientEmail,
		invoiceNumber: context.invoiceNumber,
		amountDisplay: context.amountDisplay,
		subject: action.subject,
		finalText: action.finalText,
		approvedByName: context.approvedByName,
		approvedAt: action.approvedAt ? action.approvedAt.toISOString() : null,
		sentAt: action.sentAt ? action.sentAt.toISOString() : null,
		createdAt: action.createdAt.toISOString(),
	};
}
