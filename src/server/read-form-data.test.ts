import { describe, expect, test } from "bun:test";
import {
	BodyTooLargeError,
	DEFAULT_MAX_BODY_SIZE,
	readFormData,
	resolveMaxBodySize,
} from "./read-form-data.js";

describe(readFormData, () => {
	test("parses urlencoded form data and leaves the original request unread", async () => {
		let request = new Request("http://remix.utils/", {
			method: "POST",
			headers: { "content-type": "application/x-www-form-urlencoded" },
			body: "csrf=token&name=value",
		});

		let formData = await readFormData(request, 1024);

		expect(formData.get("csrf")).toBe("token");
		expect(formData.get("name")).toBe("value");
		expect(request.bodyUsed).toBe(false);
		expect((await request.formData()).get("csrf")).toBe("token");
	});

	test("parses multipart form data including the boundary", async () => {
		let body = new FormData();
		body.set("csrf", "token");
		body.set("file", new File(["hello"], "note.txt"));

		let request = new Request("http://remix.utils/", {
			method: "POST",
			body,
		});

		let formData = await readFormData(request, 1024);
		let file = formData.get("file");

		expect(formData.get("csrf")).toBe("token");
		expect(file).toBeInstanceOf(File);
		expect(file instanceof File ? file.name : null).toBe("note.txt");
	});

	test("rejects an oversized Content-Length without consuming the body", async () => {
		let request = new Request("http://remix.utils/", {
			method: "POST",
			headers: {
				"content-type": "application/x-www-form-urlencoded",
				"content-length": "4096",
			},
			body: "csrf=token",
		});

		await expect(readFormData(request, 1024)).rejects.toBeInstanceOf(BodyTooLargeError);
		expect(request.bodyUsed).toBe(false);
	});

	test("rejects a chunked body that exceeds the limit", async () => {
		let encoder = new TextEncoder();
		let body = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(encoder.encode("csrf=token&"));
				controller.enqueue(encoder.encode(`padding=${"a".repeat(2048)}`));
				controller.close();
			},
		});

		let request = new Request("http://remix.utils/", {
			method: "POST",
			headers: { "content-type": "application/x-www-form-urlencoded" },
			body,
			duplex: "half",
		});

		await expect(readFormData(request, 1024)).rejects.toBeInstanceOf(BodyTooLargeError);
	});

	test("ignores an invalid Content-Length and counts streamed bytes", async () => {
		let request = new Request("http://remix.utils/", {
			method: "POST",
			headers: {
				"content-type": "application/x-www-form-urlencoded",
				"content-length": "not-a-number",
			},
			body: `csrf=token&padding=${"a".repeat(2048)}`,
		});

		await expect(readFormData(request, 1024)).rejects.toBeInstanceOf(BodyTooLargeError);
	});
});

describe(resolveMaxBodySize, () => {
	test("defaults to 1 MiB", () => {
		expect(resolveMaxBodySize(undefined)).toBe(DEFAULT_MAX_BODY_SIZE);
		expect(DEFAULT_MAX_BODY_SIZE).toBe(1024 * 1024);
	});

	test("falls back to the default for invalid values", () => {
		expect(resolveMaxBodySize(Number.NaN)).toBe(DEFAULT_MAX_BODY_SIZE);
		expect(resolveMaxBodySize(Number.POSITIVE_INFINITY)).toBe(DEFAULT_MAX_BODY_SIZE);
		expect(resolveMaxBodySize(-1)).toBe(DEFAULT_MAX_BODY_SIZE);
	});
});
