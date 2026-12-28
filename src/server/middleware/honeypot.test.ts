import { describe, expect, mock, test } from "bun:test";
import { redirect } from "react-router";
import { createHoneypotMiddleware } from "./honeypot.js";
import { runMiddleware } from "./test-helper.js";

describe(createHoneypotMiddleware, () => {
	test("can get the Honeypot input props", async () => {
		let [, getInputProps] = createHoneypotMiddleware();
		let props = await getInputProps();

		expect(props).toEqual({
			nameFieldName: "name__confirm",
			validFromFieldName: "from__confirm",
			encryptedValidFrom: expect.any(String),
		});
	});

	test("if the request has no body the middleware does nothing", async () => {
		let [middleware] = createHoneypotMiddleware();

		let request = new Request("https://remix.utils");

		let response = await runMiddleware(middleware, {
			request,
			async next() {
				return Response.json(null);
			},
		});

		expect(response.json()).resolves.toBeNull();
	});

	test("if the request is not a form submission the middleware does nothing", async () => {
		let [middleware] = createHoneypotMiddleware();
		let request = new Request("https://remix.utils", {
			method: "POST",
			body: JSON.stringify({}),
			headers: { "Content-Type": "application/json" },
		});
		let response = await runMiddleware(middleware, {
			request,
			async next() {
				return Response.json(null);
			},
		});

		expect(response.json()).resolves.toBeNull();
	});

	test("if the request is x-www-form-urlencoded the spam check runs", async () => {
		let [middleware, getInputProps] = createHoneypotMiddleware();
		let inputProps = await getInputProps();

		let body = new URLSearchParams();
		body.set(inputProps.nameFieldName, "");
		if (inputProps.validFromFieldName) {
			body.set(inputProps.validFromFieldName, inputProps.encryptedValidFrom);
		}

		let request = new Request("https://remix.utils", {
			method: "POST",
			body,
			headers: { "Content-Type": "application/x-www-form-urlencoded" },
		});

		let response = await runMiddleware(middleware, {
			request,
			async next() {
				return Response.json(null);
			},
		});

		expect(response.json()).resolves.toBeNull();
	});

	test("if the request is a case-variant form Content-Type the spam check still runs", async () => {
		let onSpam = mock().mockImplementation(() => redirect("/"));
		let next = mock().mockImplementation(() => Response.json(null));

		let [middleware, getInputProps] = createHoneypotMiddleware({ onSpam });
		let inputProps = await getInputProps();

		let body = new URLSearchParams();
		body.set(inputProps.nameFieldName, "spam");
		if (inputProps.validFromFieldName) {
			body.set(inputProps.validFromFieldName, inputProps.encryptedValidFrom);
		}

		let request = new Request("https://remix.utils", {
			method: "POST",
			body,
			headers: { "Content-Type": "Application/X-WWW-Form-Urlencoded" },
		});
		let response = await runMiddleware(middleware, { request, next });

		expect(response).toEqual(redirect("/"));
		expect(onSpam).toHaveBeenCalledTimes(1);
		expect(next).not.toHaveBeenCalled();
	});

	test("if the request is multipart/form-data the spam check runs", async () => {
		let [middleware, getInputProps] = createHoneypotMiddleware();
		let inputProps = await getInputProps();

		let body = new FormData();
		body.set(inputProps.nameFieldName, "");
		if (inputProps.validFromFieldName) {
			body.set(inputProps.validFromFieldName, inputProps.encryptedValidFrom);
		}

		let request = new Request("https://remix.utils", { method: "POST", body });

		let response = await runMiddleware(middleware, {
			request,
			async next() {
				return Response.json(null);
			},
		});

		expect(response.json()).resolves.toBeNull();
	});

	test("if the valid from field is malformed the middleware runs the onSpam helper", async () => {
		let onSpam = mock().mockImplementation(() => redirect("/"));
		let next = mock().mockImplementation(() => Response.json(null));

		let [middleware, getInputProps] = createHoneypotMiddleware({
			onSpam,
		});

		let inputProps = await getInputProps();

		let body = new URLSearchParams();
		body.set(inputProps.nameFieldName, "");
		if (inputProps.validFromFieldName) {
			body.set(inputProps.validFromFieldName, "!!!not base64!!!");
		}

		let request = new Request("https://remix.utils", {
			method: "POST",
			body,
			headers: { "Content-Type": "application/x-www-form-urlencoded" },
		});
		let response = await runMiddleware(middleware, { request, next });

		expect(response).toEqual(redirect("/"));
		expect(onSpam).toHaveBeenCalledTimes(1);
		expect(next).not.toHaveBeenCalled();
	});

	test("if the request is spam the middleware runs the onSpam helper", async () => {
		let onSpam = mock().mockImplementation(() => redirect("/"));
		let next = mock().mockImplementation(() => Response.json(null));

		let [middleware, getInputProps] = createHoneypotMiddleware({
			onSpam,
		});

		let inputProps = await getInputProps();

		let body = new URLSearchParams();
		body.set(inputProps.nameFieldName, "spam");
		if (inputProps.validFromFieldName) {
			body.set(inputProps.validFromFieldName, inputProps.encryptedValidFrom);
		}

		let request = new Request("https://remix.utils", {
			method: "POST",
			body,
			headers: { "Content-Type": "application/x-www-form-urlencoded" },
		});
		let response = await runMiddleware(middleware, { request, next });

		expect(response).toEqual(redirect("/"));
		expect(onSpam).toHaveBeenCalledTimes(1);
		expect(next).not.toHaveBeenCalled();
	});

	test("answers 413 for a form body larger than maxBodySize", async () => {
		let onSpam = mock().mockImplementation(() => redirect("/"));
		let next = mock().mockImplementation(() => Response.json(null));
		let [middleware] = createHoneypotMiddleware({ onSpam, maxBodySize: 1024 });

		let request = new Request("https://remix.utils", {
			method: "POST",
			headers: { "Content-Type": "application/x-www-form-urlencoded" },
			body: `name__confirm=&padding=${"a".repeat(4096)}`,
		});

		let response = await runMiddleware(middleware, { request, next });

		expect(response.status).toBe(413);
		expect(onSpam).not.toHaveBeenCalled();
		expect(next).not.toHaveBeenCalled();
	});

	test("answers 413 for an oversized Content-Length without running the spam check", async () => {
		let onSpam = mock().mockImplementation(() => redirect("/"));
		let next = mock().mockImplementation(() => Response.json(null));
		let [middleware, getInputProps] = createHoneypotMiddleware({
			onSpam,
			maxBodySize: 1024,
		});
		let inputProps = await getInputProps();

		let body = new URLSearchParams();
		body.set(inputProps.nameFieldName, "");
		if (inputProps.validFromFieldName) {
			body.set(inputProps.validFromFieldName, inputProps.encryptedValidFrom);
		}

		let request = new Request("https://remix.utils", {
			method: "POST",
			headers: {
				"Content-Type": "application/x-www-form-urlencoded",
				"Content-Length": "4096",
			},
			body,
		});

		let response = await runMiddleware(middleware, { request, next });

		expect(response.status).toBe(413);
		expect(onSpam).not.toHaveBeenCalled();
		expect(next).not.toHaveBeenCalled();
	});

	test("answers 413 for a chunked form body larger than maxBodySize", async () => {
		let next = mock().mockImplementation(() => Response.json(null));
		let [middleware] = createHoneypotMiddleware({ maxBodySize: 1024 });
		let encoder = new TextEncoder();

		let body = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(encoder.encode("name__confirm=&"));
				for (let index = 0; index < 8; index++) {
					controller.enqueue(encoder.encode(`padding=${"a".repeat(1024)}&`));
				}
				controller.close();
			},
		});

		let request = new Request("https://remix.utils", {
			method: "POST",
			headers: { "Content-Type": "application/x-www-form-urlencoded" },
			body,
			duplex: "half",
		});

		let response = await runMiddleware(middleware, { request, next });

		expect(response.status).toBe(413);
		expect(next).not.toHaveBeenCalled();
	});

	test("still checks honeypot fields when the body is within maxBodySize", async () => {
		let [middleware, getInputProps] = createHoneypotMiddleware({ maxBodySize: 1024 });
		let inputProps = await getInputProps();

		let body = new URLSearchParams();
		body.set(inputProps.nameFieldName, "");
		if (inputProps.validFromFieldName) {
			body.set(inputProps.validFromFieldName, inputProps.encryptedValidFrom);
		}

		let request = new Request("https://remix.utils", {
			method: "POST",
			body,
			headers: { "Content-Type": "application/x-www-form-urlencoded" },
		});

		let response = await runMiddleware(middleware, {
			request,
			async next() {
				return Response.json(null);
			},
		});

		expect(response.json()).resolves.toBeNull();
		expect(request.bodyUsed).toBe(false);
		expect((await request.formData()).get(inputProps.nameFieldName)).toBe("");
	});

	test("throws RangeError for an invalid maxBodySize", () => {
		expect(() => createHoneypotMiddleware({ maxBodySize: -1 })).toThrow(RangeError);
		expect(() => createHoneypotMiddleware({ maxBodySize: Number.NaN })).toThrow(RangeError);
		expect(() => createHoneypotMiddleware({ maxBodySize: Number.POSITIVE_INFINITY })).toThrow(
			RangeError,
		);
	});
});
