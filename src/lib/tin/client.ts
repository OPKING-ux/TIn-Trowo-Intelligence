/**
 * TIn browser data layer — thin fetch helpers for the same-origin /api/tin routes.
 */

import * as mock from "./mock";
import type {
	TinActionResult,
	TinActionsResponse,
	TinChatResponse,
	TinMessagesResponse,
} from "./types";

/**
 * Mock switch: true serves the bundled mock payloads (src/lib/tin/mock.ts)
 * without hitting the API; false calls the same-origin routes under /api/tin/.
 */
export const TIN_USE_MOCK = false;

export type TinApiFailure = {
	error: string;
	status: number;
	code: string | null;
};

async function parseJson(res: Response): Promise<unknown> {
	const text = await res.text();
	if (!text) return null;
	try {
		return JSON.parse(text);
	} catch {
		return null;
	}
}

function extractError(
	payload: unknown,
	status: number,
	fallback: string,
): TinApiFailure {
	const record =
		typeof payload === "object" && payload !== null
			? (payload as Record<string, unknown>)
			: {};
	const nestedError =
		typeof record.error === "object" && record.error !== null
			? (record.error as Record<string, unknown>)
			: null;
	const message =
		typeof record.error === "string"
			? record.error
			: typeof record.message === "string"
				? record.message
				: fallback;
	const code =
		nestedError && typeof nestedError.code === "string"
			? nestedError.code
			: null;
	return { error: message, status, code };
}

async function request<T>(
	path: string,
	init?: RequestInit,
	fallbackError = "Something went wrong.",
): Promise<{ data: T } | TinApiFailure> {
	try {
		const res = await fetch(path, {
			...init,
			headers: {
				"Content-Type": "application/json",
				...init?.headers,
			},
		});
		const payload = await parseJson(res);
		if (!res.ok) {
			return extractError(payload, res.status, fallbackError);
		}
		const record =
			typeof payload === "object" && payload !== null
				? (payload as Record<string, unknown>)
				: {};
		// Route handlers return the data payload directly; tolerate an envelope too.
		if (
			record.data &&
			typeof record.data === "object" &&
			!("message" in record)
		) {
			return { data: record.data as T };
		}
		return { data: payload as T };
	} catch {
		return { error: "Network error", status: 0, code: null };
	}
}

export async function getMessages(): Promise<
	{ data: TinMessagesResponse } | TinApiFailure
> {
	if (TIN_USE_MOCK) return { data: await mock.mockGetMessages() };
	return request<TinMessagesResponse>(
		"/api/tin/messages",
		undefined,
		"Could not load history.",
	);
}

export async function sendChat(
	message: string,
	conversationId: string | null,
): Promise<{ data: TinChatResponse } | TinApiFailure> {
	if (TIN_USE_MOCK)
		return { data: await mock.mockChat(message, conversationId) };
	return request<TinChatResponse>(
		"/api/tin/chat",
		{
			method: "POST",
			body: JSON.stringify({ conversationId, message }),
		},
		"TIn is busy, try again",
	);
}

export async function getActions(): Promise<
	{ data: TinActionsResponse } | TinApiFailure
> {
	if (TIN_USE_MOCK) return { data: await mock.mockGetActions() };
	return request<TinActionsResponse>(
		"/api/tin/actions",
		undefined,
		"Could not load actions.",
	);
}

export async function approveAction(
	actionId: string,
	editedText?: string,
): Promise<{ data: TinActionResult } | TinApiFailure> {
	if (TIN_USE_MOCK) {
		const result = await mock.mockApprove(actionId, editedText);
		if ("error" in result) {
			return {
				error: result.error.message,
				status: result.error.code === "NOT_FOUND" ? 404 : 409,
				code: result.error.code,
			};
		}
		return { data: result };
	}
	const body = editedText ? JSON.stringify({ editedText }) : "{}";
	return request<TinActionResult>(
		`/api/tin/actions/${actionId}/approve`,
		{ method: "POST", body },
		"Could not send. Try again.",
	);
}

export async function cancelAction(
	actionId: string,
): Promise<{ data: TinActionResult } | TinApiFailure> {
	if (TIN_USE_MOCK) {
		const result = await mock.mockCancel(actionId);
		if ("error" in result) {
			return {
				error: result.error.message,
				status: result.error.code === "NOT_FOUND" ? 404 : 409,
				code: result.error.code,
			};
		}
		return { data: result };
	}
	return request<TinActionResult>(
		`/api/tin/actions/${actionId}/cancel`,
		{ method: "POST", body: "{}" },
		"Could not cancel. Try again.",
	);
}
