/** POST /api/tin/actions/:id/approve — approve a draft (simulated send in demo mode). */
import { type NextRequest, NextResponse } from "next/server";
import { approveAction } from "@/lib/tin/actions";
import { DEMO_BUSINESS_ID, getDemoStore } from "@/lib/tin/demo-store";
import { TinError } from "@/lib/tin/errors";

const DEMO_USER_ID = "demo-user";

export async function POST(
	req: NextRequest,
	{ params }: { params: Promise<{ id: string }> },
) {
	const { id } = await params;
	const body = (await req.json().catch(() => ({}))) as { editedText?: string };
	try {
		const result = await approveAction(
			getDemoStore(),
			DEMO_BUSINESS_ID,
			DEMO_USER_ID,
			id,
			typeof body.editedText === "string" ? { editedText: body.editedText } : {},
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
