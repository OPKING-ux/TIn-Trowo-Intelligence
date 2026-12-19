/**
 * The TIn chat loop: save the user message, run the model with the four
 * read/draft tools (max 3 steps), build cards from tool results, save the
 * reply. Without a model key (or on model/rate-limit errors) it falls back
 * to canned replies for the three suggested prompts so the demo never breaks.
 */
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { generateText, isStepCount, type ModelMessage } from "ai";
import { cardSummaryLine } from "./cards";
import { tinNotFound, tinValidation } from "./errors";
import { buildTinSystemPrompt } from "./prompt";
import { getDebtorsData, getSalesComparisonData, getSalesSummaryData } from "./queries";
import type { TinStore } from "./store";
import {
	buildTinTools,
	runCreateReminderDraft,
	TIN_TOOL_NAMES,
	type TinToolName,
} from "./tools";
import type { ConversationRow, DraftCard, MessageRow, TinCard } from "./types";

const MAX_MESSAGE_LENGTH = 2000;
const HISTORY_LIMIT = 10;
const MAX_STEPS = 3;

export function getTinModel() {
	const apiKey = process.env.OPENROUTER_API_KEY?.trim();
	const modelName = process.env.TIN_MODEL?.trim() || "qwen/qwen3-coder";
	if (!apiKey) return null;
	const openrouter = createOpenAICompatible({
		name: "openrouter",
		baseURL: "https://openrouter.ai/api/v1",
		apiKey,
	});
	return openrouter(modelName);
}

export type ChatMessageDto = {
	id: string;
	role: "user" | "assistant";
	content: string;
	cards: TinCard[] | null;
	createdAt: string;
};

export function toHistoryMessages(messages: MessageRow[]): ModelMessage[] {
	const out: ModelMessage[] = [];
	for (const message of messages) {
		if (message.role !== "user" && message.role !== "assistant") continue;
		let content = message.content;
		if (
			message.role === "assistant" &&
			message.cards &&
			message.cards.length > 0
		) {
			const line = cardSummaryLine(message.cards);
			if (line) content = `${content}\n${line}`;
		}
		out.push({ role: message.role, content });
	}
	return out;
}

/** Strip internal `[cards: ...]` / `[draft: ...]` context lines echoed by some models. */
export function sanitizeReplyText(text: string): string {
	const kept = text
		.split(/\r?\n/)
		.filter((line) => !/^\s*\[(cards?|draft)\b/i.test(line));
	return kept.join("\n").trim();
}

export function extractCardsFromSteps(
	steps: Array<{
		toolResults?: Array<{ toolName?: string; output?: unknown }>;
	}>,
): TinCard[] {
	const cards: TinCard[] = [];
	for (const step of steps) {
		for (const result of step.toolResults ?? []) {
			const toolName = result.toolName as TinToolName | undefined;
			if (!toolName || !TIN_TOOL_NAMES.includes(toolName)) continue;
			const output = result.output as Record<string, unknown> | null;
			if (!output || typeof output !== "object") continue;
			if ("error" in output) continue;
			if ("type" in output && typeof output.type === "string") {
				cards.push(output as unknown as TinCard);
			}
		}
	}
	return cards;
}

export async function resolveConversation(
	store: TinStore,
	businessId: string,
	userId: string,
	conversationId: string | null,
	firstMessage: string,
): Promise<ConversationRow> {
	if (conversationId) {
		const conversation = await store.getConversationForBusiness(
			businessId,
			conversationId,
		);
		if (!conversation) {
			throw tinNotFound("Conversation not found.");
		}
		return conversation;
	}
	const existing = await store.getLatestConversation(businessId, userId);
	if (existing) return existing;
	const title = firstMessage.slice(0, 40) || "New conversation";
	return store.createConversation(businessId, userId, title);
}

export type CannedReply = {
	content: string;
	cards: TinCard[];
};

/**
 * Deterministic no-model fallback so the demo works with zero setup and
 * degrades gracefully if the model or rate limit errors. Uses the same
 * tool data functions — never invents numbers.
 */
export async function buildCannedReply(
	store: TinStore,
	businessId: string,
	now: Date,
	message: string,
	ids: { conversationId?: string | null; messageId?: string | null } = {},
): Promise<CannedReply> {
	const lower = message.toLowerCase();

	// A reminder request drafts for the biggest debtor (the one the debtors
	// answer names first) — never invents amounts; the tool fills the template.
	if (/(remind|draft|email|send)/.test(lower)) {
		const debtors = await getDebtorsData(store, businessId, now);
		if ("message" in debtors) {
			return { content: "You have no unpaid invoices.", cards: [] };
		}
		const biggest = debtors.items[0];
		const teller = /firm/.test(lower) ? "firm" : "polite";
		const draft = await runCreateReminderDraft(
			store,
			{
				businessId,
				conversationId: ids.conversationId ?? null,
				messageId: ids.messageId ?? null,
				now,
			},
			{ invoiceId: biggest.invoiceId, tone: teller },
		);
		if ("error" in draft) {
			return {
				content:
					draft.error === "NO_EMAIL"
						? "That customer has no email address on file."
						: "I could not find that invoice.",
				cards: [],
			};
		}
		return {
			content: `I've drafted a ${teller} reminder for ${draft.customerName}. Nothing is sent until you approve it.`,
			cards: [draft],
		};
	}

	if (/(owe|debt|unpaid|invoice)/.test(lower)) {
		const debtors = await getDebtorsData(store, businessId, now);
		if ("message" in debtors) {
			return { content: "You have no unpaid invoices.", cards: [] };
		}
		const biggest = debtors.items[0];
		const content = `You have ${debtors.count} unpaid invoices totaling ${debtors.totalOutstandingDisplay}. ${biggest.customerName} owes the most, ${biggest.amountDisplay}${biggest.daysOverdue ? `, ${biggest.daysOverdue} days overdue` : ""}. Want me to draft a reminder for them?`;
		return { content, cards: [debtors] };
	}

	if (/(why|sales|change|week|month|down|up|drop)/.test(lower)) {
		const card = await getSalesComparisonData(store, businessId, "week", now);
		const topMover = card.productMovers[0];
		const quiet = card.quietCustomers[0];
		const direction =
			card.direction === "up"
				? "up"
				: card.direction === "down"
					? "down"
					: "flat";
		const parts = [
			`Sales are ${direction}${card.changePercent !== null ? ` ${Math.abs(card.changePercent)}%` : ""} on the previous 7 days, from ${card.previous.totalDisplay} to ${card.current.totalDisplay}.`,
		];
		if (topMover) parts.push(`${topMover.name} moved the most (${topMover.changeDisplay}).`);
		if (quiet) parts.push(`${quiet.name}, one of your customers, did not order this week.`);
		return { content: parts.join(" "), cards: [card] };
	}

	if (/(summary|today|made|revenue|total)/.test(lower)) {
		const card = await getSalesSummaryData(store, businessId, "today", now);
		const content = `Today you made ${card.totalDisplay} from ${card.orderCount} ${card.orderCount === 1 ? "order" : "orders"}.${card.topProducts[0] ? ` Top product: ${card.topProducts[0].name} (${card.topProducts[0].totalDisplay}).` : ""}`;
		return { content, cards: [card] };
	}

	if (/(restock|reorder|stock)/.test(lower)) {
		return {
			content:
				"I can't check stock levels yet. I can help with who owes you money, how sales changed this week, or drafting a payment reminder.",
			cards: [],
		};
	}

	return {
		content:
			"I can tell you who owes you, why sales moved, or draft a reminder to a client. Try one of the suggestions.",
		cards: [],
	};
}

export type ChatDeps = {
	store: TinStore;
	modelFactory?: () => ReturnType<typeof getTinModel>;
	now?: () => Date;
	generate?: (args: {
		model: NonNullable<ReturnType<typeof getTinModel>>;
		system: string;
		messages: ModelMessage[];
		tools: ReturnType<typeof buildTinTools>;
	}) => Promise<{
		text: string;
		steps: Array<{
			toolResults?: Array<{ toolName?: string; output?: unknown }>;
		}>;
	}>;
};

export async function chat(
	deps: ChatDeps,
	businessId: string,
	userId: string,
	input: { conversationId: string | null; message: string },
): Promise<{ conversationId: string; message: ChatMessageDto }> {
	const message = (input.message ?? "").trim();
	if (message.length < 1 || message.length > MAX_MESSAGE_LENGTH) {
		throw tinValidation("Message must be between 1 and 2000 characters.");
	}

	let conversation: ConversationRow;
	try {
		conversation = await resolveConversation(
			deps.store,
			businessId,
			userId,
			input.conversationId ?? null,
			message,
		);
	} catch (error) {
		// The demo store lives in serverless memory, so a conversation id from
		// an earlier instance may no longer exist. Fall back to latest-or-create
		// instead of failing the request.
		if (
			input.conversationId &&
			error instanceof Error &&
			(error as { code?: string }).code === "NOT_FOUND"
		) {
			conversation = await resolveConversation(
				deps.store,
				businessId,
				userId,
				null,
				message,
			);
		} else {
			throw error;
		}
	}

	const userMessage = await deps.store.insertMessage({
		conversationId: conversation.id,
		role: "user",
		content: message,
		cards: null,
	});
	await deps.store.touchConversation(conversation.id);

	const now = deps.now ? deps.now() : new Date();
	const model = deps.modelFactory ? deps.modelFactory() : getTinModel();

	let text = "";
	let steps: Array<{
		toolResults?: Array<{ toolName?: string; output?: unknown }>;
	}> = [];

	if (model) {
		const businessName =
			(await deps.store.getBusinessName(businessId)) ?? "your business";
		const recent = await deps.store.getRecentMessages(
			conversation.id,
			HISTORY_LIMIT + 1,
		);
		const prior = recent
			.slice(0, Math.max(0, recent.length - 1))
			.slice(-HISTORY_LIMIT);
		const history: ModelMessage[] = toHistoryMessages(prior);
		const tools = buildTinTools(deps.store, {
			businessId,
			conversationId: conversation.id,
			messageId: userMessage.id,
			now,
		});

		try {
			const run =
				deps.generate ??
				((args) =>
					generateText({
						model: args.model,
						system: args.system,
						messages: args.messages,
						tools: args.tools,
						stopWhen: isStepCount(MAX_STEPS),
						// qwen/qwen3-coder needs temperature 0 to call tools reliably.
						temperature: 0,
					}) as Promise<{
						text: string;
						steps: Array<{
							toolResults?: Array<{ toolName?: string; output?: unknown }>;
						}>;
					}>);
			const result = await run({
				model,
				system: buildTinSystemPrompt(businessName),
				messages: [...history, { role: "user", content: message }],
				tools,
			});
			text = sanitizeReplyText((result.text ?? "").trim());
			steps = result.steps ?? [];
		} catch (error) {
			// Graceful degradation: log without secrets, fall through to canned reply.
			console.error("[tin] model call failed:", {
				message: error instanceof Error ? error.message : "unknown error",
			});
		}
	}

	let cards = extractCardsFromSteps(steps);
	let content = text;

	if (!content) {
		const canned = await buildCannedReply(deps.store, businessId, now, message, {
			conversationId: conversation.id,
			messageId: userMessage.id,
		});
		content = canned.content;
		cards = canned.cards;
	}

	// If the model answered with prose about a draft but never called the tool,
	// keep the contract honest: the reply is text only unless a tool made a card.
	const draftCard = cards.find((c): c is DraftCard => c.type === "draft");

	const assistantMessage = await deps.store.insertMessage({
		conversationId: conversation.id,
		role: "assistant",
		content: draftCard ? content : content,
		cards: cards.length > 0 ? cards : null,
	});
	await deps.store.touchConversation(conversation.id);

	return {
		conversationId: conversation.id,
		message: {
			id: assistantMessage.id,
			role: "assistant",
			content,
			cards: cards.length > 0 ? cards : null,
			createdAt: assistantMessage.createdAt.toISOString(),
		},
	};
}
