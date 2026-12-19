/**
 * Mock payloads for the TIn chat UI — used only while TIN_USE_MOCK is true
 * in ./client.ts.
 */

import type {
	TinAction,
	TinActionResult,
	TinActionsResponse,
	TinChatResponse,
	TinDebtorItem,
	TinDraftCard,
	TinMessage,
	TinMessagesResponse,
} from "./types";

const CONVERSATION_ID = "c0000000-0000-0000-0000-000000000001";

export const MOCK_DEBTORS: TinDebtorItem[] = [
	{
		invoiceId: "i0000000-0000-0000-0000-000000000041",
		invoiceNumber: "INV-0041",
		customerId: "u0000000-0000-0000-0000-000000000001",
		customerName: "Alhaji Musa",
		amount: 15000000,
		amountDisplay: "150,000",
		dueDate: "2026-12-07T00:00:00.000Z",
		daysOverdue: 12,
		hasEmail: true,
	},
	{
		invoiceId: "i0000000-0000-0000-0000-000000000038",
		invoiceNumber: "INV-0038",
		customerId: "u0000000-0000-0000-0000-000000000002",
		customerName: "Madam Kemi",
		amount: 7200000,
		amountDisplay: "72,000",
		dueDate: "2026-11-29T00:00:00.000Z",
		daysOverdue: 20,
		hasEmail: true,
	},
	{
		invoiceId: "i0000000-0000-0000-0000-000000000043",
		invoiceNumber: "INV-0043",
		customerId: "u0000000-0000-0000-0000-000000000003",
		customerName: "Mrs Adeola",
		amount: 4500000,
		amountDisplay: "45,000",
		dueDate: "2026-12-14T00:00:00.000Z",
		daysOverdue: 5,
		hasEmail: true,
	},
	{
		invoiceId: "i0000000-0000-0000-0000-000000000044",
		invoiceNumber: "INV-0044",
		customerId: "u0000000-0000-0000-0000-000000000004",
		customerName: "Mr Tunde",
		amount: 2850000,
		amountDisplay: "28,500",
		dueDate: "2026-12-16T00:00:00.000Z",
		daysOverdue: 3,
		hasEmail: true,
	},
];

export const MOCK_DRAFT: TinDraftCard = {
	type: "draft",
	actionId: "a0000000-0000-0000-0000-000000000001",
	status: "drafted",
	actionType: "payment_reminder",
	channel: "email",
	customerName: "Alhaji Musa",
	recipientEmail: "demo-inbox@example.com",
	invoiceId: "i0000000-0000-0000-0000-000000000041",
	invoiceNumber: "INV-0041",
	amountDisplay: "150,000",
	subject: "Reminder: invoice INV-0041",
	draftText:
		"Hello Alhaji Musa,\n\nI hope you are well. This is a friendly reminder that invoice INV-0041 for 150,000 was due on 7 December and is now 12 days overdue.\n\nYou can pay using the link below. If you have already paid, please ignore this message.\n\nThank you.",
	canApprove: true,
};

export const MOCK_APPROVE_RESULT: TinActionResult = {
	action: {
		id: "a0000000-0000-0000-0000-000000000001",
		actionType: "payment_reminder",
		channel: "email",
		status: "sent",
		customerName: "Alhaji Musa",
		recipientEmail: "demo-inbox@example.com",
		invoiceNumber: "INV-0041",
		amountDisplay: "150,000",
		subject: "Reminder: invoice INV-0041",
		finalText: "Hello Alhaji Musa, ...",
		approvedByName: "Aisha",
		approvedAt: "2026-12-19T11:04:30.000Z",
		sentAt: "2026-12-19T11:04:31.000Z",
		createdAt: "2026-12-19T11:03:50.000Z",
	},
};

function mockChatReply(message: string): TinMessage {
	const lower = message.toLowerCase();
	const stamp = "2026-12-19T11:02:11.000Z";

	if (lower.includes("owe") || lower.includes("debt")) {
		return {
			id: "m0000000-0000-0000-0000-000000000002",
			role: "assistant",
			content:
				"You have 4 unpaid invoices. Alhaji Musa owes the most, 150,000, 12 days overdue. Want me to draft a reminder for him?",
			cards: [
				{
					type: "debtors",
					title: "Unpaid invoices",
					totalOutstanding: 29550000,
					totalOutstandingDisplay: "295,500",
					count: 4,
					items: MOCK_DEBTORS,
				},
			],
			createdAt: stamp,
		};
	}

	if (lower.includes("remind")) {
		return {
			id: "m0000000-0000-0000-0000-000000000004",
			role: "assistant",
			content:
				"I've drafted a polite reminder for Alhaji Musa. Nothing is sent until you approve it.",
			cards: [{ ...MOCK_DRAFT }],
			createdAt: "2026-12-19T11:03:50.000Z",
		};
	}

	if (lower.includes("sales") || lower.includes("week")) {
		return {
			id: "m0000000-0000-0000-0000-000000000006",
			role: "assistant",
			content:
				"Sales are down 32% on the previous 7 days, from 606,000 to 412,000. Ankara fabric fell the most, and Mrs Bello, one of your top customers, did not order. A good next step is to reach out to Mrs Bello.",
			cards: [
				{
					type: "sales_change",
					period: "week",
					title: "Sales: last 7 days vs the 7 days before",
					current: {
						label: "Last 7 days",
						total: 41200000,
						totalDisplay: "412,000",
						orderCount: 14,
					},
					previous: {
						label: "Previous 7 days",
						total: 60600000,
						totalDisplay: "606,000",
						orderCount: 19,
					},
					changePercent: -32,
					direction: "down",
					productMovers: [
						{
							productId: "p0000000-0000-0000-0000-000000000001",
							name: "Ankara fabric",
							currentDisplay: "64,000",
							previousDisplay: "210,000",
							changeDisplay: "-146,000",
							direction: "down",
						},
					],
					quietCustomers: [
						{
							customerId: "u0000000-0000-0000-0000-000000000010",
							name: "Mrs Bello",
							lastOrderDate: "2026-12-09T00:00:00.000Z",
							lastOrderAmountDisplay: "118,000",
							previousPeriodTotalDisplay: "118,000",
						},
						{
							customerId: "u0000000-0000-0000-0000-000000000011",
							name: "Chief Ibrahim",
							lastOrderDate: "2026-12-07T00:00:00.000Z",
							lastOrderAmountDisplay: "54,000",
							previousPeriodTotalDisplay: "54,000",
						},
					],
				},
			],
			createdAt: "2026-12-19T11:06:02.000Z",
		};
	}

	return {
		id: "m0000000-0000-0000-0000-000000000008",
		role: "assistant",
		content:
			"I can tell you who owes you, why sales moved, or draft a reminder to a client. Try one of the suggestions.",
		cards: [],
		createdAt: stamp,
	};
}

// In-memory mock state, so approve/cancel/history behave consistently in mock mode.
const state: {
	conversationId: string | null;
	messages: TinMessage[];
	actions: Map<string, TinAction>;
} = {
	conversationId: null,
	messages: [],
	actions: new Map(),
};

export async function mockGetMessages(): Promise<TinMessagesResponse> {
	// Draft cards in history must reflect the current action status.
	const messages = state.messages.map((message) => {
		if (!message.cards) return message;
		const cards = message.cards.map((card) => {
			if (card.type !== "draft") return card;
			const draft = card as TinDraftCard;
			const action = state.actions.get(draft.actionId);
			if (!action) return card;
			return {
				...draft,
				status: action.status,
				canApprove: action.status === "drafted",
				draftText: action.finalText ?? draft.draftText,
			};
		});
		return { ...message, cards };
	});
	return {
		conversationId: state.conversationId,
		messages,
	};
}

export async function mockChat(
	message: string,
	conversationId: string | null,
): Promise<TinChatResponse> {
	const cid = conversationId ?? CONVERSATION_ID;
	state.conversationId = cid;
	const userMessage: TinMessage = {
		id: `m0000000-0000-0000-0000-0000000000${state.messages.length + 1}`,
		role: "user",
		content: message,
		cards: null,
		createdAt: "2026-12-19T11:02:00.000Z",
	};
	state.messages.push(userMessage);
	const reply = mockChatReply(message);
	state.messages.push(reply);
	if (reply.cards) {
		for (const card of reply.cards) {
			if (card.type === "draft") {
				const draft = card as TinDraftCard;
				state.actions.set(draft.actionId, {
					id: draft.actionId,
					actionType: draft.actionType,
					channel: draft.channel,
					status: draft.status as TinAction["status"],
					customerName: draft.customerName,
					recipientEmail: draft.recipientEmail,
					invoiceNumber: draft.invoiceNumber,
					amountDisplay: draft.amountDisplay,
					subject: draft.subject,
					finalText: null,
					approvedByName: null,
					approvedAt: null,
					sentAt: null,
					createdAt: reply.createdAt,
				});
			}
		}
	}
	return { conversationId: cid, message: reply };
}

export async function mockApprove(
	actionId: string,
	editedText?: string,
): Promise<TinActionResult | { error: { code: string; message: string } }> {
	const existing = state.actions.get(actionId);
	if (!existing) {
		return {
			error: { code: "NOT_FOUND", message: "Action not found." },
		};
	}
	if (existing.status !== "drafted") {
		return {
			error: {
				code: "ACTION_NOT_DRAFTED",
				message: "This reminder was already handled.",
			},
		};
	}
	const action: TinAction = {
		...MOCK_APPROVE_RESULT.action,
		finalText: editedText ?? MOCK_APPROVE_RESULT.action.finalText,
	};
	state.actions.set(actionId, action);
	return { action };
}

export async function mockCancel(
	actionId: string,
): Promise<TinActionResult | { error: { code: string; message: string } }> {
	const existing = state.actions.get(actionId);
	if (!existing) {
		return {
			error: { code: "NOT_FOUND", message: "Action not found." },
		};
	}
	if (existing.status !== "drafted") {
		return {
			error: {
				code: "ACTION_NOT_DRAFTED",
				message: "This reminder was already handled.",
			},
		};
	}
	const action: TinAction = { ...existing, status: "cancelled" };
	state.actions.set(actionId, action);
	return { action };
}

export async function mockGetActions(): Promise<TinActionsResponse> {
	return {
		actions: [...state.actions.values()].reverse(),
		nextCursor: null,
	};
}
