"use client";

// Card renderers for TIn chat: debtors, sales change, sales summary, and the draft approval card (Send / Edit / Delete).
import { useState } from "react";
import { approveAction, cancelAction } from "@/lib/tin/client";
import type {
	TinAction,
	TinDebtorsCard,
	TinDraftCard,
	TinSalesChangeCard,
	TinSalesSummaryCard,
} from "@/lib/tin/types";
import { TinIcon } from "./icons";

function daysOverdueLabel(daysOverdue: number | null): string {
	if (daysOverdue === null) return "no due date";
	if (daysOverdue <= 0) return "not due yet";
	return `${daysOverdue} ${daysOverdue === 1 ? "day" : "days"} overdue`;
}

export function DebtorsCard({ card }: { card: TinDebtorsCard }) {
	return (
		<div className="flex flex-col gap-2 w-full max-w-[520px]">
			<div className="flex items-center justify-between gap-2 px-1">
				<span className="text-[12px] font-bold text-ghost">
					{card.title || "Unpaid invoices"}
				</span>
				<span className="text-[12px] text-muted">
					{card.count} · {card.totalOutstandingDisplay}
				</span>
			</div>
			<div className="flex flex-col gap-2">
				{card.items.map((item) => (
					<div
						key={item.invoiceId}
						className="flex items-center justify-between gap-3 bg-ink-2 border border-ink-3 rounded-xl px-3 py-2.5"
					>
						<div className="min-w-0">
							<p className="text-[13px] font-semibold text-ghost m-0 truncate">
								{item.customerName}
							</p>
							<p className="text-[12px] m-0 text-muted">
								{item.invoiceNumber} ·{" "}
								<span
									className={
										item.daysOverdue !== null && item.daysOverdue > 0
											? "text-danger"
											: "text-warn"
									}
								>
									{daysOverdueLabel(item.daysOverdue)}
								</span>
							</p>
						</div>
						<span className="text-[13px] font-bold text-ghost whitespace-nowrap">
							{item.amountDisplay}
						</span>
					</div>
				))}
			</div>
		</div>
	);
}

export function SalesChangeCard({ card }: { card: TinSalesChangeCard }) {
	const directionClass =
		card.direction === "up"
			? "text-accent"
			: card.direction === "down"
				? "text-danger"
				: "text-muted";
	const arrow =
		card.direction === "up" ? "▲" : card.direction === "down" ? "▼" : "•";
	const changeLabel =
		card.changePercent === null
			? "—"
			: `${card.changePercent > 0 ? "+" : ""}${card.changePercent}%`;

	return (
		<div className="w-full max-w-[520px] bg-ink-2 border border-ink-3 rounded-2xl p-3.5 flex flex-col gap-3">
			<p className="text-[13px] font-semibold text-ghost m-0">{card.title}</p>

			<div className="grid grid-cols-2 gap-2">
				<div className="rounded-xl bg-ink border border-ink-3 p-2.5">
					<p className="text-[11px] text-muted m-0">{card.current.label}</p>
					<p className="text-[16px] font-bold text-ghost m-0">
						{card.current.totalDisplay}
					</p>
					<p className="text-[11px] text-muted m-0">
						{card.current.orderCount} orders
					</p>
				</div>
				<div className="rounded-xl bg-ink border border-ink-3 p-2.5">
					<p className="text-[11px] text-muted m-0">{card.previous.label}</p>
					<p className="text-[16px] font-bold text-ghost m-0">
						{card.previous.totalDisplay}
					</p>
					<p className="text-[11px] text-muted m-0">
						{card.previous.orderCount} orders
					</p>
				</div>
			</div>

			<p className="text-[12px] text-muted m-0">
				<span className={`font-bold ${directionClass}`}>
					{arrow} {changeLabel}
				</span>{" "}
				vs previous period
			</p>

			{card.productMovers.length > 0 && (
				<div>
					<p className="text-[11px] font-semibold text-muted uppercase m-0 mb-1">
						Products that moved
					</p>
					{card.productMovers.map((mover) => (
						<div
							key={mover.productId}
							className="flex items-center justify-between py-1.5 border-t border-ink-3 text-[12px]"
						>
							<span className="text-ghost truncate">{mover.name}</span>
							<span
								className={
									mover.direction === "up"
										? "text-accent font-bold"
										: mover.direction === "down"
											? "text-danger font-bold"
											: "text-muted font-bold"
								}
							>
								{mover.changeDisplay}
							</span>
						</div>
					))}
				</div>
			)}

			{card.quietCustomers.length > 0 && (
				<div>
					<p className="text-[11px] font-semibold text-muted uppercase m-0 mb-1">
						Quiet customers
					</p>
					{card.quietCustomers.map((customer) => (
						<div
							key={customer.customerId}
							className="flex items-center justify-between py-1.5 border-t border-ink-3 text-[12px]"
						>
							<span className="text-ghost truncate">{customer.name}</span>
							<span className="text-muted">
								{customer.previousPeriodTotalDisplay} before
							</span>
						</div>
					))}
				</div>
			)}
		</div>
	);
}

export function SalesSummaryCard({ card }: { card: TinSalesSummaryCard }) {
	const periodLabel =
		card.period === "today"
			? "Today"
			: card.period === "week"
				? "Last 7 days"
				: "Last 30 days";

	return (
		<div className="w-full max-w-[520px] bg-ink-2 border border-ink-3 rounded-2xl p-3.5 flex flex-col gap-2">
			<div className="flex items-center justify-between">
				<p className="text-[12px] font-semibold text-muted m-0">
					{periodLabel}
				</p>
				<p className="text-[15px] font-bold text-ghost m-0">
					{card.totalDisplay}
				</p>
			</div>
			<p className="text-[12px] text-muted m-0">{card.orderCount} orders</p>
			{card.topProducts.length > 0 && (
				<div>
					{card.topProducts.map((product) => (
						<div
							key={product.name}
							className="flex items-center justify-between py-1 border-t border-ink-3 text-[12px]"
						>
							<span className="text-ghost truncate">{product.name}</span>
							<span className="text-muted">
								{product.totalDisplay} · {product.quantity} sold
							</span>
						</div>
					))}
				</div>
			)}
		</div>
	);
}

export function DraftCard({
	card,
	onActionUpdated,
	onRefresh,
}: {
	card: TinDraftCard;
	onActionUpdated?: (action: TinAction) => void;
	onRefresh?: () => void;
}) {
	const [editing, setEditing] = useState(false);
	const [editedText, setEditedText] = useState(card.draftText);
	const [busy, setBusy] = useState<"approve" | "cancel" | null>(null);
	const [notice, setNotice] = useState<string | null>(null);

	const status = card.status;
	const canApprove = card.canApprove && status === "drafted";

	const handleApprove = async () => {
		if (busy) return;
		setBusy("approve");
		setNotice(null);
		const text = editing && editedText.trim() ? editedText.trim() : undefined;
		const result = await approveAction(card.actionId, text);
		if ("error" in result) {
			setBusy(null);
			if (result.code === "ACTION_NOT_DRAFTED" || result.status === 409) {
				setEditing(false);
				setNotice("This reminder was already handled.");
				onRefresh?.();
				return;
			}
			setNotice(
				result.status === 502 || result.status === 0
					? "Could not send. Try again."
					: result.error || "Could not send. Try again.",
			);
			return;
		}
		setBusy(null);
		setEditing(false);
		if (result.data.action.finalText)
			setEditedText(result.data.action.finalText);
		onActionUpdated?.(result.data.action);
	};

	const handleCancel = async () => {
		if (busy) return;
		setBusy("cancel");
		setNotice(null);
		const result = await cancelAction(card.actionId);
		if ("error" in result) {
			setBusy(null);
			if (result.code === "ACTION_NOT_DRAFTED" || result.status === 409) {
				setEditing(false);
				setNotice("This reminder was already handled.");
				onRefresh?.();
				return;
			}
			setNotice("Could not cancel. Try again.");
			return;
		}
		setBusy(null);
		setEditing(false);
		onActionUpdated?.(result.data.action);
	};

	const inFlight = busy !== null;

	return (
		<div className="w-full max-w-[520px] bg-ink-2 border border-accent/40 rounded-2xl p-3.5 flex flex-col gap-2.5">
			<span className="text-[12px] font-bold text-accent">
				Draft for your approval
			</span>
			<p className="text-[13px] font-semibold text-ghost m-0">
				{card.customerName} · {card.amountDisplay} · {card.invoiceNumber}
			</p>
			<p className="text-[12px] text-muted m-0">
				{card.recipientEmail} · {card.subject}
			</p>

			{editing ? (
				<textarea
					aria-label="Edit message"
					value={editedText}
					onChange={(e) => setEditedText(e.target.value)}
					className="w-full min-h-[120px] bg-ink border border-accent rounded-xl px-3 py-2.5 text-[13px] text-ghost resize-y"
				/>
			) : (
				<div className="bg-ink border border-ink-3 rounded-xl px-3 py-2.5 text-[13px] text-muted whitespace-pre-wrap">
					{editedText}
				</div>
			)}

			{notice && (
				<p className="text-[12px] text-danger m-0" role="alert">
					{notice}
				</p>
			)}

			{canApprove ? (
				<div className="flex flex-wrap gap-2">
					<button
						type="button"
						disabled={inFlight}
						onClick={handleApprove}
						className="px-3.5 py-2 rounded-lg bg-accent text-[#04201a] text-[13px] font-bold disabled:opacity-50 cursor-pointer border-none"
					>
						{busy === "approve" ? "Sending…" : "Send"}
					</button>
					<button
						type="button"
						disabled={inFlight}
						onClick={() => {
							if (editing) {
								setEditing(false);
							} else {
								setEditing(true);
							}
						}}
						className="px-3.5 py-2 rounded-lg border border-ink-3 bg-transparent text-ghost text-[13px] font-medium disabled:opacity-50 cursor-pointer"
					>
						{editing ? "Done editing" : "Edit"}
					</button>
					<button
						type="button"
						disabled={inFlight}
						onClick={handleCancel}
						className="px-3.5 py-2 rounded-lg border border-ink-3 bg-transparent text-ghost text-[13px] font-medium disabled:opacity-50 cursor-pointer"
					>
						{busy === "cancel" ? "Deleting…" : "Delete"}
					</button>
				</div>
			) : status === "sent" ? (
				<div className="flex items-center gap-2 text-accent text-[13px] font-semibold">
					<TinIcon name="check" size={16} />
					Sent to {card.customerName}
				</div>
			) : status === "cancelled" ? (
				<div className="flex items-center gap-2 text-muted text-[13px] font-semibold">
					<TinIcon name="x" size={16} />
					Cancelled. Nothing was sent.
				</div>
			) : (
				<p className="text-[12px] text-muted m-0">Status: {status}</p>
			)}
		</div>
	);
}
