/**
 * Money, date and timezone helpers for TIn.
 * Amounts are integers in minor units (kobo); day logic uses Africa/Lagos.
 */

export const TIN_TIMEZONE = "Africa/Lagos";

/** Naira decimal string -> integer kobo (e.g. "150000.00" -> 15000000). */
export function toMinor(amount: string | number, currency = "NGN"): number {
	const factor = currency === "NGN" ? 100 : 100;
	const value = Number(amount);
	if (!Number.isFinite(value)) return 0;
	return Math.round(value * factor);
}

/** Integer kobo -> naira number (e.g. 15000000 -> 150000). */
export function fromMinor(amountMinor: number): number {
	return amountMinor / 100;
}

/** Formats an integer minor-unit amount as a display string, e.g. 15000000 -> "150,000". */
export function formatMoney(
	amountMinor: number,
	currency = "NGN",
	sign: "auto" | "never" = "auto",
): string {
	const formatted = new Intl.NumberFormat("en-NG", {
		minimumFractionDigits: 0,
		maximumFractionDigits: 2,
	}).format(Math.abs(fromMinor(amountMinor)));

	if (sign === "never") return formatted;
	if (amountMinor < 0) return `-${formatted}`;
	if (amountMinor > 0) return `+${formatted}`;
	return formatted;
}

/** Absolute money display without sign, e.g. "150,000". */
export function formatAmount(amountMinor: number, currency = "NGN"): string {
	return formatMoney(amountMinor, currency, "never");
}

/** Signed change display, e.g. "-146,000" or "+12,000". */
export function formatChange(deltaMinor: number, currency = "NGN"): string {
	if (deltaMinor === 0) return formatAmount(0, currency);
	const formatted = formatAmount(Math.abs(deltaMinor), currency);
	return deltaMinor > 0 ? `+${formatted}` : `-${formatted}`;
}

/** Calendar date parts for an instant in the given timezone. */
export function zonedDateParts(date: Date, timeZone = TIN_TIMEZONE) {
	const parts = new Intl.DateTimeFormat("en-CA", {
		timeZone,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).formatToParts(date);
	const get = (type: string) =>
		parts.find((part) => part.type === type)?.value ?? "";
	return {
		year: Number(get("year")),
		month: Number(get("month")),
		day: Number(get("day")),
	};
}

export function zonedDateKey(date: Date, timeZone = TIN_TIMEZONE): string {
	const { year, month, day } = zonedDateParts(date, timeZone);
	return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Day number (days since epoch) for the calendar date in the timezone. */
export function zonedDayNumber(date: Date, timeZone = TIN_TIMEZONE): number {
	const { year, month, day } = zonedDateParts(date, timeZone);
	return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

/**
 * Whole days between the due date and now, using calendar days in Africa/Lagos.
 * null when there is no due date; 0 when the due date is today or in the future.
 */
export function daysOverdue(
	dueDate: Date | null | undefined,
	now: Date = new Date(),
	timeZone = TIN_TIMEZONE,
): number | null {
	if (!dueDate) return null;
	const diff =
		zonedDayNumber(now, timeZone) - zonedDayNumber(dueDate, timeZone);
	return diff > 0 ? diff : 0;
}

export function formatDueDate(date: Date, timeZone = TIN_TIMEZONE): string {
	return new Intl.DateTimeFormat("en-GB", {
		timeZone,
		day: "numeric",
		month: "long",
	}).format(date);
}

/** Start of the calendar day in Africa/Lagos (UTC+1, no DST). */
export function startOfTodayLagos(now: Date = new Date()): Date {
	const key = zonedDateKey(now, TIN_TIMEZONE);
	return new Date(`${key}T00:00:00+01:00`);
}
