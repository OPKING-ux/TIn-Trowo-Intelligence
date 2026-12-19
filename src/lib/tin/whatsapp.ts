/**
 * Pure helpers for the Twilio WhatsApp webhook: command parsing, plain-text
 * card formatting and TwiML building. No network or env access here, so they
 * can be unit-tested directly.
 */
import type {
	DebtorsCard,
	DraftCard,
	SalesChangeCard,
	SalesSummaryCard,
	TinCard,
} from "./types";

export type WhatsappCommand =
	| { type: "approve"; actionId: string }
	| { type: "cancel"; actionId: string }
	| { type: "message" };

/** Recognise "APPROVE <actionId>" / "CANCEL <actionId>" replies to a draft card. */
export function parseWhatsappCommand(body: string): WhatsappCommand {
	const trimmed = body.trim();
	const approve = /^approve\s+(\S+)$/i.exec(trimmed);
	if (approve) return { type: "approve", actionId: approve[1] };
	const cancel = /^cancel\s+(\S+)$/i.exec(trimmed);
	if (cancel) return { type: "cancel", actionId: cancel[1] };
	return { type: "message" };
}

const DEBTORS_LIMIT = 5;

function formatDebtorsCard(card: DebtorsCard): string {
	const lines = [
		`*${card.title || "Unpaid invoices"}* — ${card.count} invoices, ${card.totalOutstandingDisplay} total`,
	];
	for (const item of card.items.slice(0, DEBTORS_LIMIT)) {
		const overdue =
			item.daysOverdue === null
				? "no due date"
				: item.daysOverdue > 0
					? `${item.daysOverdue} days overdue`
					: "not due yet";
		lines.push(`• ${item.customerName} — ${item.amountDisplay} (${item.invoiceNumber}, ${overdue})`);
	}
	if (card.items.length > DEBTORS_LIMIT) {
		lines.push(`…and ${card.items.length - DEBTORS_LIMIT} more`);
	}
	return lines.join("\n");
}

function formatDraftCard(card: DraftCard): string {
	return [
		`*Draft for your approval*`,
		`${card.customerName} — ${card.amountDisplay} (${card.invoiceNumber})`,
		`To: ${card.recipientEmail}`,
		`Subject: ${card.subject}`,
		"",
		card.draftText,
		"",
		`Reply *APPROVE ${card.actionId}* to send or *CANCEL ${card.actionId}* to discard.`,
	].join("\n");
}

function formatSalesChangeCard(card: SalesChangeCard): string {
	const change =
		card.changePercent === null ? "n/a" : `${card.changePercent}%`;
	const lines = [
		`*${card.title}*`,
		`${card.current.label}: ${card.current.totalDisplay} (${card.current.orderCount} orders)`,
		`${card.previous.label}: ${card.previous.totalDisplay} (${card.previous.orderCount} orders)`,
		`Change: ${change} (${card.direction})`,
	];
	if (card.productMovers.length > 0) {
		lines.push("", "Products that moved:");
		for (const mover of card.productMovers.slice(0, 5)) {
			lines.push(`• ${mover.name}: ${mover.changeDisplay}`);
		}
	}
	if (card.quietCustomers.length > 0) {
		lines.push("", "Quiet customers:");
		for (const customer of card.quietCustomers.slice(0, 5)) {
			lines.push(`• ${customer.name} (${customer.previousPeriodTotalDisplay} before)`);
		}
	}
	return lines.join("\n");
}

function formatSalesSummaryCard(card: SalesSummaryCard): string {
	const lines = [`*Sales summary — ${card.period}*`, `Total: ${card.totalDisplay} (${card.orderCount} orders)`];
	if (card.topProducts.length > 0) {
		lines.push("Top products:");
		for (const product of card.topProducts.slice(0, 5)) {
			lines.push(`• ${product.name}: ${product.totalDisplay} (${product.quantity} sold)`);
		}
	}
	return lines.join("\n");
}

/** Plain-text WhatsApp version of the reply text and any cards. */
export function formatWhatsappReply(
	content: string,
	cards: TinCard[] | null | undefined,
): string {
	const parts: string[] = [];
	if (content.trim()) parts.push(content.trim());
	for (const card of cards ?? []) {
		if (card.type === "debtors") parts.push(formatDebtorsCard(card));
		else if (card.type === "draft") parts.push(formatDraftCard(card));
		else if (card.type === "sales_change") parts.push(formatSalesChangeCard(card));
		else if (card.type === "sales_summary") parts.push(formatSalesSummaryCard(card));
	}
	return parts.join("\n\n");
}

/** Escape XML special characters for TwiML text content. */
export function escapeXml(value: string): string {
	return value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&apos;");
}

/** TwiML response with one WhatsApp message (plain text, no HTML). */
export function buildTwiml(message: string): string {
	return `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${escapeXml(message)}</Message></Response>`;
}

/** Normalise a Twilio "whatsapp:+234..." address to a stable phone id. */
export function phoneFromTwilioAddress(address: string): string {
	return address.trim().replace(/^whatsapp:/i, "").trim();
}
