/** GET /api/tin/actions — list drafted/sent/cancelled actions, newest first. */
import { type NextRequest, NextResponse } from "next/server";
import { listActions } from "@/lib/tin/actions";
import { DEMO_BUSINESS_ID, getDemoStore } from "@/lib/tin/demo-store";
import { TinError } from "@/lib/tin/errors";

export async function GET(req: NextRequest) {
	const search = req.nextUrl.searchParams;
	const cursor = search.get("cursor")?.trim() || undefined;
	const limitParam = search.get("limit");
	const limit = limitParam ? Number(limitParam) : undefined;
	try {
		const result = await listActions(getDemoStore(), DEMO_BUSINESS_ID, {
			limit: limit !== undefined && Number.isFinite(limit) ? limit : undefined,
			cursor,
		});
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
