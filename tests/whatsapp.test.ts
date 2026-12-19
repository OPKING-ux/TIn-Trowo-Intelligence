/**
 * Twilio WhatsApp helper tests: command parsing and plain-text card replies.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	buildTwiml,
	formatWhatsappReply,
	parseWhatsappCommand,
	phoneFromTwilioAddress,
} from "../src/lib/tin/whatsapp";

test("parses APPROVE and CANCEL commands", () => {
	assert.deepEqual(parseWhatsappCommand("APPROVE act_0001"), {
		type: "approve",
		actionId: "act_0001",
	});
	assert.deepEqual(parseWhatsappCommand("cancel act_0002 "), {
		type: "cancel",
		actionId: "act_0002",
	});
	assert.deepEqual(parseWhatsappCommand("who owes me money?"), {
		type: "message",
	});
});

test("draft card reply includes the actionId and approve/cancel instructions", () => {
	const reply = formatWhatsappReply("I've drafted a reminder.", [
		{
			type: "draft",
			actionId: "act_0001",
			status: "drafted",
			actionType: "payment_reminder",
			channel: "email",
			customerName: "Alhaji Musa",
			recipientEmail: "alhaji.musa@demo.invalid",
			invoiceId: "inv_0041",
			invoiceNumber: "INV-0041",
			amountDisplay: "150,000",
			subject: "Reminder: invoice INV-0041",
			draftText: "Hello Alhaji Musa, ...",
			canApprove: true,
		},
	]);
	assert.match(reply, /Alhaji Musa/);
	assert.match(reply, /APPROVE act_0001/);
	assert.match(reply, /CANCEL act_0001/);
});

test("TwiML escapes XML and normalises whatsapp addresses", () => {
	const xml = buildTwiml("Alhaji & Madam <Kemi>");
	assert.match(xml, /Alhaji &amp; Madam &lt;Kemi&gt;/);
	assert.equal(phoneFromTwilioAddress("whatsapp:+2348012345678"), "+2348012345678");
});
