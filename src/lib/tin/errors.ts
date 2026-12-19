/**
 * Error type for the TIn agent layer; API routes map it to the contract envelope.
 */

export type TinErrorCode =
	| "NOT_FOUND"
	| "ACTION_NOT_DRAFTED"
	| "VALIDATION_ERROR"
	| "RECIPIENT_NOT_ALLOWED"
	| "EMAIL_SEND_FAILED"
	| "TIN_MODEL_UNAVAILABLE";

const TIN_ERROR_STATUS: Record<TinErrorCode, number> = {
	NOT_FOUND: 404,
	ACTION_NOT_DRAFTED: 409,
	VALIDATION_ERROR: 422,
	RECIPIENT_NOT_ALLOWED: 422,
	EMAIL_SEND_FAILED: 502,
	TIN_MODEL_UNAVAILABLE: 503,
};

export class TinError extends Error {
	readonly code: TinErrorCode;
	readonly status: number;

	constructor(code: TinErrorCode, message?: string) {
		super(message ?? code);
		this.name = "TinError";
		this.code = code;
		this.status = TIN_ERROR_STATUS[code];
	}
}

export const tinNotFound = (message = "Not found.") =>
	new TinError("NOT_FOUND", message);
export const tinNotDrafted = (message = "This action is no longer a draft.") =>
	new TinError("ACTION_NOT_DRAFTED", message);
export const tinValidation = (message: string) =>
	new TinError("VALIDATION_ERROR", message);
export const tinRecipientNotAllowed = (message = "Recipient is not allowed.") =>
	new TinError("RECIPIENT_NOT_ALLOWED", message);
export const tinEmailFailed = (message = "Could not send the email.") =>
	new TinError("EMAIL_SEND_FAILED", message);
export const tinModelUnavailable = (message = "TIn is busy, try again.") =>
	new TinError("TIN_MODEL_UNAVAILABLE", message);
