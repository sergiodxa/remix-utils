import { describe, expect, test } from "bun:test";
import { IP } from "@sdxc/ip";
import { CLIENT_IP_HEADERS, getClientIPAddress } from "./get-client-ip-address.js";

/** The address getClientIPAddress answers for the given headers, as text. */
function read(init: HeadersInit): string | null {
	return (
		getClientIPAddress(new Request("https://example.com", { headers: init }))?.toString() ?? null
	);
}

/** A request carrying Cloudflare's `cf` marker, as the Workers runtime delivers one. */
function cloudflareRequest(init: HeadersInit): Request {
	let request = new Request("https://example.com", { headers: init });
	Object.defineProperty(request, "cf", { value: { country: "US" } });
	return request;
}

describe(getClientIPAddress, () => {
	test("returns an IP for an IPv4 address", () => {
		let ip = getClientIPAddress(new Headers({ "CF-Connecting-IP": "203.0.113.42" }));

		expect(ip).toBeInstanceOf(IP);
		expect(ip?.version).toBe(4);
		expect(ip?.toString()).toBe("203.0.113.42");
	});

	test("parses an IPv6 address into its canonical text", () => {
		expect(read({ "CF-Connecting-IP": "2001:0db8:85a3:0000:0000:8a2e:0370:7334" })).toBe(
			"2001:db8:85a3::8a2e:370:7334",
		);
	});

	test.each(
		CLIENT_IP_HEADERS.filter((name) => name !== "CloudFront-Viewer-Address").map((name) => [name]),
	)("discovers %s", (name) => {
		expect(read({ [name]: "203.0.113.42" })).toBe("203.0.113.42");
	});

	test.each([["X-Forwarded-For"], ["X-Vercel-Forwarded-For"]])("discovers %s", (name) => {
		expect(read({ [name]: "10.0.0.1, 203.0.113.42" })).toBe("203.0.113.42");
	});

	test("drops the port CloudFront appends to the viewer address", () => {
		expect(read({ "CloudFront-Viewer-Address": "203.0.113.42:46532" })).toBe("203.0.113.42");
		expect(
			read({ "CloudFront-Viewer-Address": "2001:0db8:85a3:0000:0000:8a2e:0370:7334:46532" }),
		).toBe("2001:db8:85a3::8a2e:370:7334");
	});

	test("returns null for a CloudFront viewer address without a port", () => {
		expect(read({ "CloudFront-Viewer-Address": "203.0.113.42" })).toBeNull();
	});

	test("returns null without any header", () => {
		expect(read({})).toBeNull();
		expect(getClientIPAddress(new Headers())).toBeNull();
	});

	test.each([
		"unknown",
		"",
		"10.0.0",
		"example.com",
		"203.0.113.42, 198.51.100.1",
		"010.0.0.1",
		"fe80::1%eth0",
	])("returns null for the malformed header %j", (value) => {
		expect(read({ "X-Real-IP": value })).toBeNull();
	});

	test("returns null for a header repeated across several lines", () => {
		let headers = new Headers();
		headers.append("CF-Connecting-IP", "203.0.113.42");
		headers.append("CF-Connecting-IP", "198.51.100.1");

		expect(getClientIPAddress(headers)).toBeNull();
	});

	test.each(["HTTP-X-Forwarded-For", "X-Forwarded", "Forwarded-For"])(
		"ignores the removed header %s",
		(name) => {
			expect(read({ [name]: "203.0.113.42" })).toBeNull();
		},
	);
});

describe("getClientIPAddress with several headers", () => {
	test("answers the address every present header agrees on", () => {
		expect(read({ "Fly-Client-IP": "203.0.113.42", "X-Real-IP": "203.0.113.42" })).toBe(
			"203.0.113.42",
		);
	});

	test("returns null when a client adds a header naming another address", () => {
		expect(read({ "X-Client-IP": "10.0.0.1", "Fly-Client-IP": "203.0.113.42" })).toBeNull();
	});

	test("returns null when a client adds a malformed header", () => {
		expect(read({ "True-Client-IP": "nope", "Fly-Client-IP": "203.0.113.42" })).toBeNull();
	});

	test("prefers a platform header over the proxy lists", () => {
		let headers = { "Fly-Client-IP": "203.0.113.42", "X-Forwarded-For": "203.0.113.42, 10.0.0.9" };

		expect(read(headers)).toBe("203.0.113.42");
	});
});

describe("getClientIPAddress with X-Forwarded-For", () => {
	test("answers the entry the proxy appended, not the one the client wrote", () => {
		expect(read({ "X-Forwarded-For": "10.0.0.1, 203.0.113.42" })).toBe("203.0.113.42");
	});

	test("joins repeated header lines in order", () => {
		let headers = new Headers();
		headers.append("X-Forwarded-For", "10.0.0.1");
		headers.append("X-Forwarded-For", "203.0.113.42");

		expect(getClientIPAddress(headers)?.toString()).toBe("203.0.113.42");
	});

	test("drops a port the proxy appended", () => {
		expect(read({ "X-Forwarded-For": "203.0.113.42:4711" })).toBe("203.0.113.42");
		expect(read({ "X-Forwarded-For": "[2001:db8::1]:4711" })).toBe("2001:db8::1");
		expect(read({ "X-Forwarded-For": "2001:db8::1" })).toBe("2001:db8::1");
	});

	test.each(["10.0.0.1, unknown", "10.0.0.1, ", "203.0.113.42:port"])(
		"returns null when the last entry of %j is not an address",
		(value) => {
			expect(read({ "X-Forwarded-For": value })).toBeNull();
		},
	);
});

describe("getClientIPAddress with Forwarded", () => {
	test.each([
		["for=192.0.2.60;proto=http;by=203.0.113.43", "192.0.2.60"],
		["for=192.0.2.43, for=198.51.100.17", "198.51.100.17"],
		["For=192.0.2.60", "192.0.2.60"],
		['for="[2001:db8:cafe::17]:4711"', "2001:db8:cafe::17"],
		['for="192.0.2.60:4711"', "192.0.2.60"],
		["for=unknown, for=192.0.2.60", "192.0.2.60"],
	] as const)("%s", (value, expected) => {
		expect(read({ Forwarded: value })).toBe(expected);
	});

	test("reads the for parameter of the last element", () => {
		let value = "for=10.0.0.1, for=203.0.113.42;proto=https;by=198.51.100.9";

		expect(read({ Forwarded: value })).toBe("203.0.113.42");
	});

	test("reads a quoted IPv6 address with a port", () => {
		expect(read({ Forwarded: 'For="[2001:db8:cafe::17]:4711"' })).toBe("2001:db8:cafe::17");
	});

	test("keeps an unclosed quote the client wrote from swallowing the proxy's element", () => {
		expect(read({ Forwarded: 'for="10.0.0.1, for=203.0.113.42' })).toBe("203.0.113.42");
	});

	test("returns null when it disagrees with X-Forwarded-For", () => {
		expect(read({ Forwarded: "for=10.0.0.1", "X-Forwarded-For": "203.0.113.42" })).toBeNull();
	});

	test.each([
		"for=unknown",
		"for=_hidden",
		'for="_gazonk"',
		"proto=https",
		"for=10.0.0.1, by=203.0.113.1",
	])("returns null for %j", (value) => {
		expect(read({ Forwarded: value })).toBeNull();
	});
});

describe("getClientIPAddress on Cloudflare Workers", () => {
	test("reads CF-Connecting-IP and ignores every other header", () => {
		let request = cloudflareRequest({
			"CF-Connecting-IP": "203.0.113.42",
			"X-Client-IP": "10.0.0.1",
		});

		expect(getClientIPAddress(request)?.toString()).toBe("203.0.113.42");
	});

	test("returns null without CF-Connecting-IP instead of trusting another header", () => {
		let request = cloudflareRequest({ "X-Real-IP": "10.0.0.1", "X-Forwarded-For": "10.0.0.2" });

		expect(getClientIPAddress(request)).toBeNull();
	});
});
