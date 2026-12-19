"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { TinChat } from "@/components/tin/TinChat";
import { TinIcon } from "@/components/tin/icons";

type LauncherView = "closed" | "mini" | "full";

/**
 * Floating TIn launcher:
 *   closed --click FAB--> fullscreen chat
 *   fullscreen --collapse--> mini panel (bottom-right)
 *   mini --expand--> fullscreen; --close--> closed
 * `initialView` lets the demo open straight into the chat.
 */
export function TinLauncher({
	initialView = "closed",
}: {
	initialView?: LauncherView;
} = {}) {
	const [view, setView] = useState<LauncherView>(initialView);

	useEffect(() => {
		if (view === "closed") return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") setView("closed");
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [view]);

	const isOpen = view !== "closed";

	return (
		<>
			{view === "mini" && (
				<section
					aria-label="TIn chat"
					className="fixed z-45 left-3 right-3 bottom-[calc(4.5rem+3.5rem)] h-[min(520px,calc(100dvh-11rem))] lg:left-auto lg:right-8 lg:bottom-[98px] lg:w-[390px] lg:h-[560px] bg-ink border border-ink-3 rounded-[18px] overflow-hidden shadow-[0_18px_50px_rgba(0,0,0,0.55)] flex flex-col animate-scale-in"
				>
					<TinChat
						variant="compact"
						onExpand={() => setView("full")}
						onClose={() => setView("closed")}
					/>
				</section>
			)}

			{view === "full" && (
				<section
					aria-label="TIn chat"
					className="fixed inset-0 z-50 bg-ink flex flex-col"
				>
					<TinChat variant="full" onCollapse={() => setView("mini")} />
				</section>
			)}

			<button
				type="button"
				onClick={() => setView(isOpen ? "closed" : "full")}
				aria-label={isOpen ? "Close TIn chat" : "Open TIn chat"}
				aria-expanded={isOpen}
				className="fixed z-45 right-4 bottom-[calc(4.5rem+14px)] lg:right-8 lg:bottom-7 w-[54px] h-[54px] rounded-full bg-accent text-[#04201a] grid place-items-center border-none cursor-pointer shadow-[0_6px_20px_rgba(0,229,160,0.28)] overflow-hidden p-0"
			>
				{isOpen ? (
					<TinIcon name="x" size={24} />
				) : (
					<Image
						src="/tin/robot-128.png"
						alt=""
						width={54}
						height={54}
						className="w-full h-full object-cover"
					/>
				)}
			</button>
		</>
	);
}
