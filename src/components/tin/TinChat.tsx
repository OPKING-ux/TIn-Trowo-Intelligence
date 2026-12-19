"use client";

// Full TIn chat component: history, suggestions, typing indicator, cards, composer and AI disclaimer.
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import {
	DebtorsCard,
	DraftCard,
	SalesChangeCard,
	SalesSummaryCard,
} from "@/components/tin/Cards";
import { TinIcon } from "@/components/tin/icons";
import { getMessages, sendChat } from "@/lib/tin/client";
import type {
	TinAction,
	TinCard,
	TinDebtorsCard,
	TinDraftCard,
	TinMessage,
	TinSalesChangeCard,
	TinSalesSummaryCard,
} from "@/lib/tin/types";

const SUGGESTIONS = [
	"Who owes me money?",
	"Why did my sales change this week?",
	"What should I restock?",
];

type ChatItem = {
	key: string;
	role: "user" | "assistant";
	content: string;
	cards: TinCard[] | null;
	pending?: boolean;
	error?: boolean;
	errorText?: string;
	failedMessage?: string;
};

function toChatItem(message: TinMessage): ChatItem {
	return {
		key: message.id,
		role: message.role,
		content: message.content,
		cards: message.cards,
	};
}

function isDebtorsCard(card: TinCard): card is TinDebtorsCard {
	return card.type === "debtors";
}
function isSalesChangeCard(card: TinCard): card is TinSalesChangeCard {
	return card.type === "sales_change";
}
function isSalesSummaryCard(card: TinCard): card is TinSalesSummaryCard {
	return card.type === "sales_summary";
}
function isDraftCard(card: TinCard): card is TinDraftCard {
	return card.type === "draft";
}

export type TinChatProps = {
	variant?: "full" | "compact";
	onBack?: () => void;
	onExpand?: () => void;
	onCollapse?: () => void;
	onClose?: () => void;
};

export function TinChat({
	variant = "full",
	onBack,
	onExpand,
	onCollapse,
	onClose,
}: TinChatProps = {}) {
	const [conversationId, setConversationId] = useState<string | null>(null);
	const [items, setItems] = useState<ChatItem[]>([]);
	const [input, setInput] = useState("");
	const [typing, setTyping] = useState(false);
	const [loadingHistory, setLoadingHistory] = useState(true);
	const [loadError, setLoadError] = useState(false);
	const messagesEndRef = useRef<HTMLDivElement>(null);
	const counterRef = useRef(0);

	const nextKey = useCallback(() => {
		counterRef.current += 1;
		return `local-${counterRef.current}`;
	}, []);

	const loadHistory = useCallback(async () => {
		setLoadingHistory(true);
		setLoadError(false);
		const result = await getMessages();
		if ("error" in result) {
			// A stale conversation id (e.g. serverless cold start) just means
			// there is no history to restore — show the empty state.
			if (result.code === "NOT_FOUND" || result.status === 404) {
				setConversationId(null);
				setItems([]);
				setLoadingHistory(false);
				return;
			}
			setLoadError(true);
			setLoadingHistory(false);
			return;
		}
		setConversationId(result.data.conversationId);
		setItems(result.data.messages.map(toChatItem));
		setLoadingHistory(false);
	}, []);

	useEffect(() => {
		void loadHistory();
	}, [loadHistory]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: re-run when a new message or typing state arrives
	useEffect(() => {
		messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
	}, [items, typing]);

	const sendMessage = useCallback(
		async (raw: string) => {
			const message = raw.trim();
			if (!message || typing) return;
			setInput("");
			setTyping(true);
			setItems((prev) => [
				...prev,
				{ key: nextKey(), role: "user", content: message, cards: null },
			]);

			let result = await sendChat(message, conversationId);
			// If the stored conversation no longer exists (serverless cold start),
			// start a fresh conversation and retry once before showing an error.
			if (
				"error" in result &&
				conversationId &&
				(result.code === "NOT_FOUND" || result.status === 404)
			) {
				setConversationId(null);
				result = await sendChat(message, null);
			}
			if ("error" in result) {
				setTyping(false);
				setItems((prev) => [
					...prev,
					{
						key: nextKey(),
						role: "assistant",
						content: "",
						cards: null,
						error: true,
						failedMessage: message,
					},
				]);
				return;
			}
			setConversationId(result.data.conversationId);
			setTyping(false);
			setItems((prev) => [...prev, toChatItem(result.data.message)]);
		},
		[conversationId, typing, nextKey],
	);

	const refreshDraftStatuses = useCallback(async () => {
		const result = await getMessages();
		if ("error" in result) return;
		setItems(result.data.messages.map(toChatItem));
	}, []);

	const applyActionUpdate = useCallback((action: TinAction) => {
		setItems((prev) =>
			prev.map((item) => {
				if (!item.cards) return item;
				let itemTouched = false;
				const cards = item.cards.map((card) => {
					if (isDraftCard(card) && card.actionId === action.id) {
						itemTouched = true;
						return {
							...card,
							status: action.status,
							draftText: action.finalText ?? card.draftText,
							canApprove: action.status === "drafted",
						};
					}
					return card;
				});
				return itemTouched ? { ...item, cards } : item;
			}),
		);
	}, []);

	const renderCard = (card: TinCard, index: number) => {
		if (isDebtorsCard(card)) {
			return <DebtorsCard key={`card-${index}`} card={card} />;
		}
		if (isSalesChangeCard(card)) {
			return <SalesChangeCard key={`card-${index}`} card={card} />;
		}
		if (isSalesSummaryCard(card)) {
			return <SalesSummaryCard key={`card-${index}`} card={card} />;
		}
		if (isDraftCard(card)) {
			return (
				<DraftCard
					key={`${card.actionId}-${index}`}
					card={card}
					onActionUpdated={applyActionUpdate}
					onRefresh={refreshDraftStatuses}
				/>
			);
		}
		// Unknown card types are ignored; the text still shows.
		return null;
	};

	const compact = variant === "compact";

	return (
		<div className="relative flex flex-col h-full min-h-0 bg-ink overflow-hidden">
			{/* Faint watermark */}
			<div
				className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
				aria-hidden="true"
			>
				<span
					className="font-black text-accent opacity-[0.035] select-none"
					style={{
						fontSize: compact ? "120px" : "clamp(90px, 22vw, 260px)",
						letterSpacing: "-0.04em",
						transform: "rotate(-8deg)",
					}}
				>
					{compact ? "" : "Trowo"}
				</span>
			</div>

			{/* Header */}
			<header className="relative z-10 flex items-center gap-2.5 px-4 py-3 border-b border-ink-3 bg-ink flex-none">
				{!compact && onBack && (
					<button
						type="button"
						onClick={onBack}
						aria-label="Back to dashboard"
						className="w-9 h-9 rounded-[10px] grid place-items-center text-muted hover:bg-ink-2 hover:text-ghost cursor-pointer bg-transparent border-none shrink-0"
					>
						<TinIcon name="back" size={20} />
					</button>
				)}
				<div className="w-9 h-9 rounded-xl overflow-hidden bg-accent/10 flex items-center justify-center flex-none">
					<Image
						src="/tin/robot-128.png"
						alt="TIn"
						width={36}
						height={36}
						className="w-full h-full object-cover"
					/>
				</div>
				<div className="min-w-0">
					<h1 className="text-[16px] leading-tight font-bold text-ghost m-0">
						TIn
					</h1>
					<p className="text-[12px] text-muted m-0">Trowo Intelligence</p>
				</div>
				<span className="flex-1" />
				{compact && onExpand && (
					<button
						type="button"
						onClick={onExpand}
						aria-label="Expand to full screen"
						className="w-9 h-9 rounded-[10px] grid place-items-center text-muted hover:bg-ink-2 hover:text-ghost cursor-pointer bg-transparent border-none shrink-0"
					>
						<TinIcon name="exp" size={18} />
					</button>
				)}
				{!compact && onCollapse && (
					<button
						type="button"
						onClick={onCollapse}
						aria-label="Collapse to mini view"
						className="w-9 h-9 rounded-[10px] grid place-items-center text-muted hover:bg-ink-2 hover:text-ghost cursor-pointer bg-transparent border-none shrink-0"
					>
						<TinIcon name="collapse" size={18} />
					</button>
				)}
				{compact && onClose && (
					<button
						type="button"
						onClick={onClose}
						aria-label="Close chat"
						className="w-9 h-9 rounded-[10px] grid place-items-center text-muted hover:bg-ink-2 hover:text-ghost cursor-pointer bg-transparent border-none shrink-0"
					>
						<TinIcon name="x" size={18} />
					</button>
				)}
			</header>

			{/* Messages */}
			<div className="relative z-10 flex-1 overflow-y-auto px-4 py-4">
				<div className="w-full max-w-[760px] mx-auto flex flex-col gap-3 min-h-full">
					{loadingHistory ? (
						<div className="m-auto text-[13px] text-muted">
							Loading conversation…
						</div>
					) : loadError ? (
						<div className="m-auto text-center">
							<p className="text-[13px] text-muted m-0 mb-3">
								Could not load your conversation.
							</p>
							<button
								type="button"
								onClick={() => void loadHistory()}
								className="px-3.5 py-2 rounded-lg bg-accent text-[#04201a] text-[13px] font-bold cursor-pointer border-none"
							>
								Try again
							</button>
						</div>
					) : items.length === 0 ? (
						<div className="m-auto text-center flex flex-col items-center gap-4 px-2">
							<div className="rounded-2xl overflow-hidden bg-accent/10 flex items-center justify-center w-[52px] h-[52px]">
								<Image
									src="/tin/robot-512.png"
									alt="TIn"
									width={52}
									height={52}
									className="w-full h-full object-cover"
								/>
							</div>
							<h2 className="text-[20px] font-semibold text-ghost max-w-[340px] m-0">
								Hi, I&apos;m TIn. Ask me about your sales, or tell me to remind
								a client.
							</h2>
							<div className="flex flex-col gap-2 w-full max-w-[340px]">
								{SUGGESTIONS.map((suggestion) => (
									<button
										key={suggestion}
										type="button"
										onClick={() => void sendMessage(suggestion)}
										className="text-left px-3.5 py-3 rounded-xl border border-ink-3 bg-ink-2 text-[13px] font-medium text-ghost cursor-pointer hover:border-accent transition-colors"
									>
										{suggestion}
									</button>
								))}
							</div>
						</div>
					) : (
						<>
							{items.map((item) =>
								item.error ? (
									<div
										key={item.key}
										className="self-start flex flex-wrap items-center gap-3 bg-danger/10 border border-danger/30 rounded-2xl px-3.5 py-3"
									>
										<span className="text-[13px] text-ghost">
											TIn is busy, try again
										</span>
										<button
											type="button"
											onClick={() =>
												void sendMessage(
													item.failedMessage ?? "Who owes me money?",
												)
											}
											className="px-3 py-1.5 rounded-lg border border-ink-3 bg-transparent text-ghost text-[12px] font-medium cursor-pointer"
										>
											Try again
										</button>
									</div>
								) : item.role === "user" ? (
									<div
										key={item.key}
										className="self-end max-w-[88%] rounded-2xl rounded-br-[5px] px-3.5 py-2.5 bg-accent text-[#04201a] text-[14px] font-medium whitespace-pre-wrap break-words"
									>
										{item.content}
									</div>
								) : (
									<div
										key={item.key}
										className="self-start max-w-[88%] flex flex-col gap-2"
									>
										{item.content && (
											<div className="rounded-2xl rounded-bl-[5px] px-3.5 py-2.5 bg-ink-2 border border-ink-3 text-[14px] text-ghost whitespace-pre-wrap break-words">
												{item.content}
											</div>
										)}
										{item.cards?.map((card, index) => renderCard(card, index))}
									</div>
								),
							)}
							{typing && (
								<div
									className="self-start flex items-center gap-1.5 bg-ink-2 border border-ink-3 px-3.5 py-3 rounded-2xl rounded-bl-[5px]"
									role="status"
									aria-label="TIn is typing"
								>
									<span className="w-[7px] h-[7px] rounded-full bg-muted animate-bounce [animation-delay:-0.3s]" />
									<span className="w-[7px] h-[7px] rounded-full bg-muted animate-bounce [animation-delay:-0.15s]" />
									<span className="w-[7px] h-[7px] rounded-full bg-muted animate-bounce" />
								</div>
							)}
						</>
					)}
					<div ref={messagesEndRef} />
				</div>
			</div>

			{/* Composer */}
			<div className="relative z-10 flex-none px-4 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] border-t border-ink-3 bg-ink">
				<form
					className="w-full max-w-[760px] mx-auto flex gap-2"
					onSubmit={(e) => {
						e.preventDefault();
						void sendMessage(input);
					}}
				>
					<input
						type="text"
						value={input}
						onChange={(e) => setInput(e.target.value)}
						placeholder="Ask TIn…"
						aria-label="Message TIn"
						autoComplete="off"
						maxLength={2000}
						className="flex-1 min-w-0 bg-ink-2 border border-ink-3 rounded-xl px-3.5 py-3 text-[14px] text-ghost outline-none focus:border-accent"
					/>
					<button
						type="submit"
						disabled={typing || !input.trim()}
						aria-label="Send"
						className="w-[46px] rounded-xl bg-accent text-[#04201a] flex items-center justify-center disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed border-none"
					>
						<TinIcon name="send" size={20} />
					</button>
				</form>
				<p className="w-full max-w-[760px] mx-auto mt-2 mb-0 text-[11px] text-subtle text-center">
					TIn is AI. AI can make mistakes.
				</p>
			</div>
		</div>
	);
}
