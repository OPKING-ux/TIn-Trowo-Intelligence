/** POST /api/tin/actions/:id/cancel — cancel a drafted action. */
import { type NextRequest, NextResponse } from "next/server";
import { cancelAction } from "@/lib/tin/actions";
import { DEMO_BUSINESS_ID, getDemoStore } from "@/lib/tin/demo-store";
import { TinError } from "@/lib/tin/errors";

export async function POST(
	_req: NextRequest,
	{ params }: { params: Promise<{ id: string }> },
) {
	const { id } = await params;
	try {
		const result = await cancelAction(getDemoStore(), DEMO_BUSINESS_ID, id);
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
