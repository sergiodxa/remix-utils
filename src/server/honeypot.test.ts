import { describe, expect, test } from "bun:test";
import { encrypt } from "../common/crypto.js";
import { Honeypot, SpamError } from "./honeypot.js";

// biome-ignore lint/suspicious/noExplicitAny: Test
function invariant(condition: any, message: string): asserts condition {
	if (!condition) throw new Error(message);
}

describe(Honeypot, () => {
	test("throws RangeError for an invalid maxBodySize", () => {
		expect(() => new Honeypot({ maxBodySize: -1 })).toThrow(RangeError);
		expect(() => new Honeypot({ maxBodySize: Number.NaN })).toThrow(RangeError);
		expect(() => new Honeypot({ maxBodySize: Number.POSITIVE_INFINITY })).toThrow(RangeError);
	});

	test("generates input props", () => {
		let props = new Honeypot().getInputProps();
		expect(props).resolves.toEqual({
			nameFieldName: "name__confirm",
			validFromFieldName: "from__confirm",
			encryptedValidFrom: expect.any(String),
		});
	});

	test("uses randomized nameFieldName", async () => {
		let honeypot = new Honeypot({ randomizeNameFieldName: true });
		let props = await honeypot.getInputProps();
		expect(props.nameFieldName.startsWith("name__confirm_")).toBeTruthy();
	});

	test("uses randomized nameFieldName with prefix", async () => {
		let honeypot = new Honeypot({
			randomizeNameFieldName: true,
			nameFieldName: "prefix",
		});
		let props = await honeypot.getInputProps();
		expect(props.nameFieldName.startsWith("prefix_")).toBeTruthy();
	});

	test("checks validity on FormData", () => {
		let formData = new FormData();
		expect(new Honeypot().check(formData)).resolves.toBeUndefined();
	});

	test("skips the check when honeypot fields are absent and strict is false", async () => {
		let formData = new FormData();
		await expect(new Honeypot().check(formData)).resolves.toBeUndefined();
		await expect(new Honeypot({ strict: false }).check(formData)).resolves.toBeUndefined();
	});

	test("throws SpamError when honeypot fields are missing and strict is true", async () => {
		let formData = new FormData();
		await expect(new Honeypot({ strict: true }).check(formData)).rejects.toThrowError(
			new SpamError("Missing honeypot input"),
		);
	});

	test("passes when honeypot fields are present and strict is true", async () => {
		let honeypot = new Honeypot({ strict: true });
		let props = await honeypot.getInputProps();
		invariant(props.validFromFieldName, "validFromFieldName is null");

		let formData = new FormData();
		formData.set(props.nameFieldName, "");
		formData.set(props.validFromFieldName, props.encryptedValidFrom);

		await expect(honeypot.check(formData)).resolves.toBeUndefined();
	});

	test("passes in strict mode when valid from is disabled and the name field is empty", async () => {
		let honeypot = new Honeypot({ strict: true, validFromFieldName: null });
		let props = await honeypot.getInputProps();

		let formData = new FormData();
		formData.set(props.nameFieldName, "");

		await expect(honeypot.check(formData)).resolves.toBeUndefined();
	});

	test("throws SpamError in strict mode when the name field is missing and valid from is disabled", async () => {
		let formData = new FormData();
		await expect(
			new Honeypot({ strict: true, validFromFieldName: null }).check(formData),
		).rejects.toThrowError(new SpamError("Missing honeypot input"));
	});

	test("checks validity of FormData with encrypted timestamp and randomized field name", async () => {
		let honeypot = new Honeypot({ randomizeNameFieldName: true });

		let props = await honeypot.getInputProps();
		invariant(props.validFromFieldName, "validFromFieldName is null");

		let formData = new FormData();
		formData.set(props.nameFieldName, "");
		formData.set(props.validFromFieldName, props.encryptedValidFrom);

		expect(honeypot.check(formData)).resolves.toBeUndefined();
	});

	test("fails validity check if input is not present", async () => {
		let honeypot = new Honeypot();
		let props = await honeypot.getInputProps();
		invariant(props.validFromFieldName, "validFromFieldName is null");

		let formData = new FormData();
		formData.set(props.validFromFieldName, props.encryptedValidFrom);

		expect(() => honeypot.check(formData)).toThrowError(new SpamError("Missing honeypot input"));
	});

	test("fails validity check if input is not empty", async () => {
		let honeypot = new Honeypot();
		let props = await honeypot.getInputProps();

		let formData = new FormData();
		formData.set(props.nameFieldName, "not empty");

		expect(() => honeypot.check(formData)).toThrowError(new SpamError("Honeypot input not empty"));
	});

	test("fails if valid from timestamp is missing", async () => {
		let honeypot = new Honeypot();
		let props = await honeypot.getInputProps();

		let formData = new FormData();
		formData.set(props.nameFieldName, "");

		expect(() => honeypot.check(formData)).toThrowError(
			new SpamError("Missing honeypot valid from input"),
		);
	});

	test("fails if the valid from field is not a token this server issued", async () => {
		let honeypot = new Honeypot({
			encryptionSeed: "SEED",
		});
		let props = await honeypot.getInputProps();
		invariant(props.validFromFieldName, "validFromFieldName is null");

		let malformed = [
			"!!!not base64!!!",
			"aa",
			btoa("x".repeat(12)),
			btoa("x".repeat(28)),
			await encrypt(Date.now().toString(), "OTHER-SEED"),
		];

		for (let validFrom of malformed) {
			let formData = new FormData();
			formData.set(props.nameFieldName, "");
			formData.set(props.validFromFieldName, validFrom);

			await expect(honeypot.check(formData)).rejects.toThrowError(
				new SpamError("Invalid honeypot valid from input"),
			);
		}

		let fileFormData = new FormData();
		fileFormData.set(props.nameFieldName, "");
		fileFormData.set(props.validFromFieldName, new File(["nope"], "note.txt"));

		await expect(honeypot.check(fileFormData)).rejects.toThrowError(
			new SpamError("Invalid honeypot valid from input"),
		);
	});

	test("fails if the timestamp is not valid", async () => {
		let honeypot = new Honeypot({
			encryptionSeed: "SEED",
		});
		let props = await honeypot.getInputProps();
		invariant(props.validFromFieldName, "validFromFieldName is null");

		let formData = new FormData();
		formData.set(props.nameFieldName, "");
		formData.set(props.validFromFieldName, await encrypt("invalid", "SEED"));

		expect(() => honeypot.check(formData)).toThrowError(
			new SpamError("Invalid honeypot valid from input"),
		);
	});

	test("fails if valid from timestamp is in the future", async () => {
		let honeypot = new Honeypot({
			encryptionSeed: "SEED",
		});

		let props = await honeypot.getInputProps();
		invariant(props.validFromFieldName, "validFromFieldName is null");

		let formData = new FormData();
		formData.set(props.nameFieldName, "");
		formData.set(props.validFromFieldName, await encrypt((Date.now() + 10_000).toString(), "SEED"));

		expect(honeypot.check(formData)).rejects.toThrowError(
			new SpamError("Honeypot valid from is in future"),
		);
	});

	test("does not check for valid from timestamp if it's set to null", async () => {
		let honeypot = new Honeypot({
			validFromFieldName: null,
		});

		let props = await honeypot.getInputProps();
		expect(props.validFromFieldName).toBeNull();

		let formData = new FormData();
		formData.set(props.nameFieldName, "");

		expect(() => honeypot.check(formData)).not.toThrow();
	});
});
