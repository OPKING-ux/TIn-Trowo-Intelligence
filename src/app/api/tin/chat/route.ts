/** POST /api/tin/chat — send a message to TIn and get the reply (JSON). */
import { type NextRequest, NextResponse } from "next/server";
import { chat } from "@/lib/tin/chat";
import { DEMO_BUSINESS_ID, getDemoStore } from "@/lib/tin/demo-store";
import { TinError } from "@/lib/tin/errors";

const DEMO_USER_ID = "demo-user";

export async function POST(req: NextRequest) {
	const body = (await req.json().catch(() => ({}))) as {
		conversationId?: string | null;
		message?: string;
	};
	try {
		const result = await chat(
			{ store: getDemoStore() },
			DEMO_BUSINESS_ID,
			DEMO_USER_ID,
			{
				conversationId:
					typeof body.conversationId === "string" && body.conversationId.trim()
						? body.conversationId.trim()
						: null,
				message: typeof body.message === "string" ? body.message : "",
			},
		);
		return NextResponse.json(result);
	} catch (error) {
		if (error instanceof TinError) {
			return NextResponse.json(
				{ status: "error", message: error.message, error: { code: error.code } },
				{ status: error.status },
			);
		}
		return NextResponse.json(
			{ status: "error", message: "Something went wrong.", error: { code: "INTERNAL" } },
			{ status: 500 },
		);
	}
}
