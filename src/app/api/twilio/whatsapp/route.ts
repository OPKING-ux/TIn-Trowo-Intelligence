/**
 * Twilio WhatsApp webhook: an inbound WhatsApp message runs the same TIn chat
 * as the dashboard; drafts can be approved or cancelled from WhatsApp.
 *
 *   GET  — health probe
 *   POST — Twilio inbound message (form-encoded) -> TwiML reply
 */
import crypto from "node:crypto";
import { approveAction, cancelAction } from "@/lib/tin/actions";
import { chat } from "@/lib/tin/chat";
import { DEMO_BUSINESS_ID, getDemoStore } from "@/lib/tin/demo-store";
import {
	buildTwiml,
	formatWhatsappReply,
	parseWhatsappCommand,
	phoneFromTwilioAddress,
} from "@/lib/tin/whatsapp";
import type { TinStore } from "@/lib/tin/store";

// Per-phone conversation id (best effort — serverless instances may recycle;
// chat() falls back to latest-or-create when an id is unknown).
const conversationsByPhone = new Map<string, string>();

function twimlResponse(message: string) {
	return new Response(buildTwiml(message), {
		status: 200,
		headers: { "content-type": "text/xml; charset=utf-8" },
	});
}

/** Validate Twilio's X-Twilio-Signature (HMAC-SHA1 over URL + sorted params). */
export function isValidTwilioSignature(
	authToken: string,
	signature: string | null,
	url: string,
	params: Record<string, string>,
): boolean {
	if (!signature) return false;
	const data =
		url +
		Object.keys(params)
			.sort()
			.map((key) => `${key}${params[key]}`)
			.join("");
	const expected = crypto
		.createHmac("sha1", authToken)
		.update(Buffer.from(data, "utf8"))
		.digest("base64");
	try {
		return crypto.timingSafeEqual(
			Buffer.from(expected, "utf8"),
			Buffer.from(signature, "utf8"),
		);
	} catch {
		return false;
	}
}

function isNotFound(error: unknown): boolean {
	return (
		typeof error === "object" &&
		error !== null &&
		(error as { code?: string }).code === "NOT_FOUND"
	);
}

async function handleInbound(store: TinStore, phone: string, body: string) {
	const userId = `wa:${phone}`;
	const text = body.trim();
	const command = parseWhatsappCommand(text);

	if (command.type === "approve") {
		try {
			const result = await approveAction(
				store,
				DEMO_BUSINESS_ID,
				userId,
				command.actionId,
				{},
			);
			return `Sent to ${result.action.customerName}.`;
		} catch (error) {
			if (isNotFound(error)) return "I couldn't find that draft. It may have expired.";
			return error instanceof Error && error.message
				? error.message
				: "Could not send. Try again.";
		}
	}

	if (command.type === "cancel") {
		try {
			const result = await cancelAction(store, DEMO_BUSINESS_ID, command.actionId);
			return `Cancelled. Nothing was sent to ${result.action.customerName}.`;
		} catch (error) {
			if (isNotFound(error)) return "I couldn't find that draft. It may have expired.";
			return error instanceof Error && error.message
				? error.message
				: "Could not cancel. Try again.";
		}
	}

	const result = await chat({ store }, DEMO_BUSINESS_ID, userId, {
		conversationId: conversationsByPhone.get(phone) ?? null,
		message: text,
	});
	conversationsByPhone.set(phone, result.conversationId);
	return formatWhatsappReply(result.message.content, result.message.cards);
}

export async function POST(req: Request) {
	const url = new URL(req.url);
	const raw = await req.text();
	const params: Record<string, string> = {};
	const form = new URLSearchParams(raw);
	for (const [key, value] of form) params[key] = value;

	const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
	if (authToken) {
		const signature = req.headers.get("x-twilio-signature");
		// Twilio signs the exact URL configured in the console. Accept the
		// configured override, the requested URL, and the trailing-slash /
		// forwarded-host variants so a console URL mismatch never drops a message.
		const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
		const forwardedProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
		const host = forwardedHost || url.host;
		const proto = forwardedProto || url.protocol.replace(":", "");
		const path = url.pathname.replace(/\/+$/, "");
		const candidates = new Set<string>([
			...(process.env.TWILIO_WEBHOOK_URL?.trim()
				? [process.env.TWILIO_WEBHOOK_URL.trim()]
				: []),
			`${url.origin}${url.pathname}`,
			`${proto}://${host}${path}`,
			`${proto}://${host}${path}/`,
		]);
		const valid = [...candidates].some((candidate) =>
			isValidTwilioSignature(authToken, signature, candidate, params),
		);
		if (!valid) {
			return new Response("Invalid Twilio signature", { status: 403 });
		}
	} else {
		console.warn("[tin] TWILIO_AUTH_TOKEN not set — signature check skipped");
	}

	const from = params.From ?? "";
	const body = params.Body ?? "";
	const phone = phoneFromTwilioAddress(from);
	if (!phone || !body.trim()) {
		return twimlResponse("Send a message to talk to TIn.");
	}

	try {
		const reply = await handleInbound(getDemoStore(), phone, body);
		return twimlResponse(reply);
	} catch (error) {
		console.error("[tin] whatsapp handler failed:", {
			message: error instanceof Error ? error.message : "unknown error",
		});
		return twimlResponse("TIn is busy, try again.");
	}
}

export async function GET() {
	return Response.json({ ok: true, service: "tin-twilio-whatsapp" });
}
