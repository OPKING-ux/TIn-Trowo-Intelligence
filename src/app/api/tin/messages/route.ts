/** GET /api/tin/messages — load conversation history for refresh. */
import { type NextRequest, NextResponse } from "next/server";
import { getMessages } from "@/lib/tin/actions";
import { DEMO_BUSINESS_ID, getDemoStore } from "@/lib/tin/demo-store";
import { TinError } from "@/lib/tin/errors";

const DEMO_USER_ID = "demo-user";

export async function GET(req: NextRequest) {
	const search = req.nextUrl.searchParams;
	const conversationId = search.get("conversationId")?.trim() || undefined;
	const limitParam = search.get("limit");
	const limit = limitParam ? Number(limitParam) : undefined;
	try {
		const result = await getMessages(
			getDemoStore(),
			DEMO_BUSINESS_ID,
			DEMO_USER_ID,
			{
				conversationId,
				limit: limit !== undefined && Number.isFinite(limit) ? limit : undefined,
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
