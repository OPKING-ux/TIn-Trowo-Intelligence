// Small icon set for the TIn chat UI (paths match the TIn design reference).

const PATHS = {
	spark:
		"M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z",
	send: "M5 12l14-7-5 14-2.5-5.5z",
	back: "M15 5l-7 7 7 7",
	exp: "M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7",
	collapse: "M9 15H4v5M15 9h5V4M4 20l6-6M20 4l-6 6",
	check: "M5 12.5l4.5 4.5L19 7",
	x: "M6 6l12 12M18 6L6 18",
} as const;

export function TinIcon({
	name,
	className,
	size = 20,
}: {
	name: keyof typeof PATHS;
	className?: string;
	size?: number;
}) {
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth={1.7}
			strokeLinecap="round"
			strokeLinejoin="round"
			className={className}
			aria-hidden="true"
		>
			<path d={PATHS[name]} />
		</svg>
	);
}
