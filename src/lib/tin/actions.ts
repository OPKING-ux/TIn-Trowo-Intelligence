/**
 * TIn action lifecycle: approve (simulated send in demo mode), cancel,
 * list actions, and message history with refreshed draft statuses.
 */
import type { z } from "zod";
import {
	tinEmailFailed,
	tinNotDrafted,
	tinNotFound,
	tinRecipientNotAllowed,
	tinValidation,
} from "./errors";
import { ActionCursorSchema, actionToDto, type TinStore } from "./store";
import type {
	DraftCard,
	MessageRow,
	TinActionDto,
	TinActionRow,
	TinCard,
} from "./types";

const DEFAULT_MESSAGES_LIMIT = 50;
const MAX_MESSAGES_LIMIT = 100;
const DEFAULT_ACTIONS_LIMIT = 20;
const MAX_ACTIONS_LIMIT = 50;
const MAX_EDITED_TEXT = 1500;

export type SendEmailArgs = {
	to: string;
	subject: string;
	templateId: string;
	variables: Record<string, unknown>;
};

export type ApproveDeps = {
	store: TinStore;
	sendEmail: (args: SendEmailArgs) => Promise<unknown>;
	sendbyteTemplateId: string;
	frontendUrl: string;
	allowlist?: string;
	now?: () => Date;
};

export function encodeCursor<T>(cursor: T): string {
	return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

export function decodeCursor<T extends z.ZodType>(
	cursor: string,
	schema: T,
): z.infer<T> {
	try {
		const json = Buffer.from(cursor, "base64url").toString("utf8");
		return schema.parse(JSON.parse(json));
	} catch {
		throw new Error("Invalid cursor");
	}
}

export function stripHtml(value: string): string {
	return value
		.replace(/<[^>]*>/g, "")
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&amp;/g, "&");
}

export function parseAllowlist(raw: string | undefined): string[] {
	if (!raw) return [];
	return raw
		.split(",")
		.map((entry) => entry.trim().toLowerCase())
		.filter(Boolean);
}

async function buildActionDto(
	store: TinStore,
	businessId: string,
	action: TinActionRow,
): Promise<TinActionDto> {
	const context = await store.getActionContext(businessId, action);
	return actionToDto(action, context);
}

export async function approveActionCore(
	deps: ApproveDeps,
	businessId: string,
	userId: string,
	actionId: string,
	input: { editedText?: string },
): Promise<{ action: TinActionDto }> {
	let editedText: string | undefined;
	if (input.editedText !== undefined) {
		const stripped = stripHtml(String(input.editedText)).trim();
		if (stripped.length < 1 || stripped.length > MAX_EDITED_TEXT) {
			throw tinValidation("editedText must be between 1 and 1500 characters.");
		}
		editedText = stripped;
	}

	const existing = await deps.store.getActionForBusiness(businessId, actionId);
	if (!existing) {
		throw tinNotFound("Action not found.");
	}

	const allowlist = parseAllowlist(deps.allowlist);
	if (
		allowlist.length > 0 &&
		!allowlist.includes(existing.recipientEmail.trim().toLowerCase())
	) {
		throw tinRecipientNotAllowed("This recipient is not allowed.");
	}

	// Atomic conditional drafted -> sending. Zero rows means it was already
	// handled (double click / already sent / cancelled).
	const claimed = await deps.store.markActionSending(businessId, actionId);
	if (!claimed) {
		throw tinNotDrafted();
	}

	const finalText = editedText ?? claimed.draftText;
	const context = await deps.store.getActionContext(businessId, claimed);
	const paymentUrl = context.invoicePublicId
		? `${deps.frontendUrl.replace(/\/$/, "")}/pay/${context.invoicePublicId}`
		: deps.frontendUrl;

	try {
		await deps.sendEmail({
			to: claimed.recipientEmail,
			subject: claimed.subject,
			templateId: deps.sendbyteTemplateId,
			variables: {
				title: claimed.subject,
				name: context.customerName,
				message: finalText,
				button_text: "Pay now",
				button_url: paymentUrl,
			},
		});
	} catch (error) {
		const lastError =
			error instanceof Error
				? error.message.slice(0, 500)
				: "Email send failed";
		await deps.store.markActionSendFailed(businessId, actionId, lastError);
		throw tinEmailFailed();
	}

	const now = deps.now ? deps.now() : new Date();
	await deps.store.markActionSent(businessId, actionId, {
		finalText,
		approvedByUserId: userId,
		approvedAt: now,
		sentAt: now,
	});

	try {
		await deps.store.recordAudit({
			businessId,
			actorUserId: userId,
			action: "tin.payment_reminder.sent",
			entity: "tin_action",
			entityId: actionId,
			metadata: {
				actionId,
				recipientEmail: claimed.recipientEmail,
				subject: claimed.subject,
				invoiceId: claimed.invoiceId,
			},
		});
	} catch {
		// Audit must never turn a successful send into an error response.
	}

	const updated = await deps.store.getActionForBusiness(businessId, actionId);
	return {
		action: await buildActionDto(
			deps.store,
			businessId,
			updated ?? {
				...claimed,
				status: "sent",
				finalText,
				approvedByUserId: userId,
				approvedAt: now,
				sentAt: now,
			},
		),
	};
}

/**
 * Demo-mode approve: "sending" is simulated — nothing leaves the process.
 * The same atomic drafted -> sending guard still prevents a double send.
 */
export async function approveAction(
	store: TinStore,
	businessId: string,
	userId: string,
	actionId: string,
	input: { editedText?: string },
): Promise<{ action: TinActionDto }> {
	return approveActionCore(
		{
			store,
			sendEmail: async () => {
				await new Promise((resolve) => setTimeout(resolve, 250));
				return { simulated: true };
			},
			sendbyteTemplateId: "demo",
			frontendUrl: "http://localhost:3000",
		},
		businessId,
		userId,
		actionId,
		input,
	);
}

export async function cancelAction(
	store: TinStore,
	businessId: string,
	actionId: string,
): Promise<{ action: TinActionDto }> {
	return cancelActionCore(store, businessId, actionId);
}

export async function cancelActionCore(
	store: TinStore,
	businessId: string,
	actionId: string,
): Promise<{ action: TinActionDto }> {
	const existing = await store.getActionForBusiness(businessId, actionId);
	if (!existing) {
		throw tinNotFound("Action not found.");
	}
	const cancelled = await store.markActionCancelled(businessId, actionId, "");
	if (!cancelled) {
		throw tinNotDrafted();
	}
	return { action: await buildActionDto(store, businessId, cancelled) };
}

export async function listActions(
	store: TinStore,
	businessId: string,
	options: { limit?: number; cursor?: string },
): Promise<{ actions: TinActionDto[]; nextCursor: string | null }> {
	const limit = Math.min(
		Math.max(1, options.limit ?? DEFAULT_ACTIONS_LIMIT),
		MAX_ACTIONS_LIMIT,
	);
	let cursor: { createdAt: Date; id: string } | undefined;
	if (options.cursor) {
		let decoded: z.infer<typeof ActionCursorSchema>;
		try {
			decoded = decodeCursor(options.cursor, ActionCursorSchema);
			if (Number.isNaN(new Date(decoded.createdAt).getTime()))
				throw new Error();
		} catch {
			throw tinValidation("Invalid cursor.");
		}
		cursor = { createdAt: new Date(decoded.createdAt), id: decoded.id };
	}

	const rows = await store.listActions(businessId, { limit, cursor });
	const hasMore = rows.length > limit;
	const page = rows.slice(0, limit);
	const actions = page.map((row) => actionToDto(row.action, row.context));
	const last = page[page.length - 1];
	const nextCursor =
		hasMore && last
			? encodeCursor({
					createdAt: last.action.createdAt.toISOString(),
					id: last.action.id,
				})
			: null;

	return { actions, nextCursor };
}

function refreshDraftCards(
	messages: MessageRow[],
	actionsById: Map<string, TinActionRow>,
): MessageRow[] {
	return messages.map((message) => {
		if (!message.cards || message.cards.length === 0) return message;
		let touched = false;
		const cards: TinCard[] = message.cards.map((card) => {
			if (card.type !== "draft") return card;
			const draft = card as DraftCard;
			const action = actionsById.get(draft.actionId);
			if (!action) return draft;
			touched = true;
			return {
				...draft,
				status: action.status,
				canApprove: action.status === "drafted",
				draftText: action.finalText ?? draft.draftText,
			};
		});
		return touched ? { ...message, cards } : message;
	});
}

export type MessageDto = {
	id: string;
	role: "user" | "assistant" | "system";
	content: string;
	cards: TinCard[] | null;
	createdAt: string;
};

export async function getMessages(
	store: TinStore,
	businessId: string,
	userId: string,
	options: { conversationId?: string; limit?: number },
): Promise<{ conversationId: string | null; messages: MessageDto[] }> {
	const limit = Math.min(
		Math.max(1, options.limit ?? DEFAULT_MESSAGES_LIMIT),
		MAX_MESSAGES_LIMIT,
	);

	let conversationId = options.conversationId ?? null;
	if (conversationId) {
		const conversation = await store.getConversationForBusiness(
			businessId,
			conversationId,
		);
		if (!conversation) {
			throw tinNotFound("Conversation not found.");
		}
	} else {
		const latest = await store.getLatestConversation(businessId, userId);
		if (!latest) {
			return { conversationId: null, messages: [] };
		}
		conversationId = latest.id;
	}

	let rows = await store.getMessages(conversationId, limit);

	const draftIds = new Set<string>();
	for (const row of rows) {
		for (const card of row.cards ?? []) {
			if (card.type === "draft") {
				draftIds.add((card as DraftCard).actionId);
			}
		}
	}
	if (draftIds.size > 0) {
		const actions = await store.getActionsByIds(businessId, [...draftIds]);
		rows = refreshDraftCards(
			rows,
			new Map(actions.map((action) => [action.id, action])),
		);
	}

	return {
		conversationId,
		messages: rows.map((row) => ({
			id: row.id,
			role: row.role,
			content: row.content,
			cards: row.cards ?? null,
			createdAt: row.createdAt.toISOString(),
		})),
	};
}
