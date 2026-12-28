import { describe, expect, test } from "bun:test";
import { BodyTooLargeError, DEFAULT_MAX_BODY_SIZE, readFormData } from "./read-form-data.js";

describe(readFormData, () => {
	test("parses urlencoded form data using the options object", async () => {
		let request = new Request("http://remix.utils/", {
			method: "POST",
			headers: { "content-type": "application/x-www-form-urlencoded" },
			body: "csrf=token&name=value",
		});

		let formData = await readFormData(request, { maxBodySize: 1024 });

		expect(formData.get("csrf")).toBe("token");
		expect(formData.get("name")).toBe("value");
		expect(request.bodyUsed).toBe(true);
	});

	test("leaves a cloned request unread for later handlers", async () => {
		let request = new Request("http://remix.utils/", {
			method: "POST",
			headers: { "content-type": "application/x-www-form-urlencoded" },
			body: "csrf=token&name=value",
		});

		let formData = await readFormData(request.clone(), { maxBodySize: 1024 });

		expect(formData.get("csrf")).toBe("token");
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

		let formData = await readFormData(request, { maxBodySize: 1024 });
		let file = formData.get("file");

		expect(formData.get("csrf")).toBe("token");
		expect(file).toBeInstanceOf(File);
		expect(file instanceof File ? file.name : null).toBe("note.txt");
	});

	test("uses the default 1 MiB max body size", async () => {
		expect(DEFAULT_MAX_BODY_SIZE).toBe(1024 * 1024);

		let request = new Request("http://remix.utils/", {
			method: "POST",
			headers: {
				"content-type": "application/x-www-form-urlencoded",
				"content-length": String(DEFAULT_MAX_BODY_SIZE + 1),
			},
			body: "csrf=token",
		});

		await expect(readFormData(request)).rejects.toBeInstanceOf(BodyTooLargeError);
	});

	test("exposes maxBodySize on BodyTooLargeError", async () => {
		let request = new Request("http://remix.utils/", {
			method: "POST",
			headers: {
				"content-type": "application/x-www-form-urlencoded",
				"content-length": "4096",
			},
			body: "csrf=token",
		});

		try {
			await readFormData(request, { maxBodySize: 1024 });
			throw new Error("Expected BodyTooLargeError");
		} catch (error) {
			expect(error).toBeInstanceOf(BodyTooLargeError);
			expect((error as BodyTooLargeError).maxBodySize).toBe(1024);
			expect((error as BodyTooLargeError).message).toBe("Request body is too large.");
		}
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

		await expect(readFormData(request, { maxBodySize: 1024 })).rejects.toBeInstanceOf(
			BodyTooLargeError,
		);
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

		await expect(readFormData(request, { maxBodySize: 1024 })).rejects.toBeInstanceOf(
			BodyTooLargeError,
		);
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

		await expect(readFormData(request, { maxBodySize: 1024 })).rejects.toBeInstanceOf(
			BodyTooLargeError,
		);
	});

	test.each([
		["negative", -1],
		["NaN", Number.NaN],
		["Infinity", Number.POSITIVE_INFINITY],
	])("throws RangeError for %s maxBodySize", async (_label, maxBodySize) => {
		let request = new Request("http://remix.utils/", {
			method: "POST",
			headers: { "content-type": "application/x-www-form-urlencoded" },
			body: "csrf=token",
		});

		await expect(readFormData(request, { maxBodySize })).rejects.toBeInstanceOf(RangeError);
	});

	test("rejects when request.signal is already aborted", async () => {
		let controller = new AbortController();
		let reason = new Error("already aborted");
		controller.abort(reason);

		let request = new Request("http://remix.utils/", {
			method: "POST",
			headers: { "content-type": "application/x-www-form-urlencoded" },
			body: "csrf=token",
			signal: controller.signal,
		});

		await expect(readFormData(request, { maxBodySize: 1024 })).rejects.toBe(reason);
	});

	test("rejects promptly when request.signal aborts mid-stream", async () => {
		let abortController = new AbortController();
		let reason = new Error("aborted mid-stream");
		let encoder = new TextEncoder();
		let pullCount = 0;

		let body = new ReadableStream<Uint8Array>({
			pull(controller) {
				pullCount += 1;
				if (pullCount === 1) {
					controller.enqueue(encoder.encode("csrf=token&"));
					return;
				}
				abortController.abort(reason);
			},
		});

		let request = new Request("http://remix.utils/", {
			method: "POST",
			headers: { "content-type": "application/x-www-form-urlencoded" },
			body,
			duplex: "half",
			signal: abortController.signal,
		});

		await expect(readFormData(request, { maxBodySize: 1024 })).rejects.toBe(reason);
	});
});
