/**
 * TIn agent tests:
 *  1. approving a draft twice sends once (second call -> ACTION_NOT_DRAFTED)
 *  2. no tool can send — the toolset is exactly the 4 read/draft tools
 *  3. sales comparison returns -32% on the demo seed
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { approveActionCore } from "../src/lib/tin/actions";
import { chat } from "../src/lib/tin/chat";
import { createDemoStore, DEMO_BUSINESS_ID } from "../src/lib/tin/demo-store";
import { getSalesComparisonData } from "../src/lib/tin/queries";
import { buildTinTools, TIN_TOOL_NAMES } from "../src/lib/tin/tools";
import { runCreateReminderDraft } from "../src/lib/tin/tools";

test("approve twice sends once", async () => {
	const store = createDemoStore();
	const draft = await runCreateReminderDraft(store, {
		businessId: DEMO_BUSINESS_ID,
		conversationId: null,
		messageId: null,
	}, { invoiceId: "inv_0041", tone: "polite" });
	assert.equal("error" in draft, false, "expected a draft card");
	if ("error" in draft) return;

	let sendCount = 0;
	const deps = {
		store,
		sendEmail: async () => {
			sendCount += 1;
			return { simulated: true };
		},
		sendbyteTemplateId: "demo",
		frontendUrl: "http://localhost:3000",
	};

	const first = await approveActionCore(
		deps,
		DEMO_BUSINESS_ID,
		"demo-user",
		draft.actionId,
		{},
	);
	assert.equal(first.action.status, "sent");
	assert.equal(sendCount, 1);

	await assert.rejects(
		() =>
			approveActionCore(deps, DEMO_BUSINESS_ID, "demo-user", draft.actionId, {}),
		(error: unknown) => {
			assert.equal((error as { code?: string }).code, "ACTION_NOT_DRAFTED");
			return true;
		},
	);
	assert.equal(sendCount, 1, "second approve must not send again");
});

test("no tool can send", () => {
	const store = createDemoStore();
	const tools = buildTinTools(store, {
		businessId: DEMO_BUSINESS_ID,
		conversationId: null,
		messageId: null,
	});
	assert.deepEqual(Object.keys(tools).sort(), [...TIN_TOOL_NAMES].sort());
	assert.deepEqual(
		Object.keys(tools).sort(),
		["createReminderDraft", "getDebtors", "getSalesComparison", "getSalesSummary"],
	);
	for (const name of Object.keys(tools)) {
		assert.equal(/send|approve|delete|edit/i.test(name), false, `unexpected tool ${name}`);
	}
});

test("sales comparison returns -32% on the seed", async () => {
	const store = createDemoStore();
	const card = await getSalesComparisonData(store, DEMO_BUSINESS_ID, "week", new Date());
	assert.equal(card.changePercent, -32);
	assert.equal(card.current.totalDisplay, "412,000");
	assert.equal(card.previous.totalDisplay, "606,000");
	assert.equal(card.productMovers[0]?.name, "Ankara fabric");
	assert.equal(card.productMovers[0]?.changeDisplay, "-146,000");
	assert.equal(card.quietCustomers[0]?.name, "Mrs Bello");
});

test("chat with an unknown conversationId recovers instead of throwing", async () => {
	const store = createDemoStore();
	const result = await chat(
		{ store, modelFactory: () => null },
		DEMO_BUSINESS_ID,
		"demo-user",
		{ conversationId: "conv_9999", message: "Who owes me money?" },
	);
	assert.ok(result.conversationId);
	assert.equal(result.message.role, "assistant");
	assert.ok(result.message.content.length > 0);
	const cards = result.message.cards ?? [];
	assert.equal(cards[0]?.type, "debtors");
});
