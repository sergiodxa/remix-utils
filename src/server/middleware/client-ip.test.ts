import { describe, expect, test } from "bun:test";
import { IP } from "@sdxc/ip";
import { RouterContextProvider } from "react-router";
import { createClientIPMiddleware } from "./client-ip.js";
import { runMiddleware } from "./test-helper.js";

describe(createClientIPMiddleware, () => {
	test("stores the address getClientIPAddress resolves for the request", async () => {
		let [middleware, getClientIP] = createClientIPMiddleware();
		let request = new Request("https://example.com", {
			headers: { "CF-Connecting-IP": "203.0.113.42" },
		});
		let context = new RouterContextProvider();

		await runMiddleware(middleware, { request, context });

		let ip = getClientIP(context);
		expect(ip).toBeInstanceOf(IP);
		expect(ip?.version).toBe(4);
		expect(ip?.toString()).toBe("203.0.113.42");
	});

	test("stores null when no header can be trusted", async () => {
		let [middleware, getClientIP] = createClientIPMiddleware();
		let context = new RouterContextProvider();

		await runMiddleware(middleware, { context });

		expect(getClientIP(context)).toBeNull();
	});

	test("stores null when single-address headers disagree", async () => {
		let [middleware, getClientIP] = createClientIPMiddleware();
		let request = new Request("https://example.com", {
			headers: { "X-Client-IP": "10.0.0.1", "Fly-Client-IP": "203.0.113.42" },
		});
		let context = new RouterContextProvider();

		await runMiddleware(middleware, { request, context });

		expect(getClientIP(context)).toBeNull();
	});

	test("on Cloudflare reads CF-Connecting-IP and ignores every other header", async () => {
		let [middleware, getClientIP] = createClientIPMiddleware();
		let request = new Request("https://example.com", {
			headers: {
				"CF-Connecting-IP": "203.0.113.42",
				"X-Client-IP": "10.0.0.1",
			},
		});
		Object.defineProperty(request, "cf", { value: { country: "US" } });
		let context = new RouterContextProvider();

		await runMiddleware(middleware, { request, context });

		expect(getClientIP(context)?.toString()).toBe("203.0.113.42");
	});
});
