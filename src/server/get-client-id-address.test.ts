import { describe, expect, test } from "bun:test";
import { getClientIPAddress } from "./get-client-ip-address.js";

const VALID_IP = "192.168.0.1";
const INVALID_IP = "abc.def.ghi.jkl";

const headerNames = [
	"X-Azure-ClientIP" /** Azure Front Door */,
	"X-Client-IP",
	"X-Forwarded-For",
	"HTTP-X-Forwarded-For",
	"Fly-Client-IP",
	"CF-Connecting-IP",
	"Fastly-Client-Ip",
	"True-Client-Ip",
	"X-Real-IP",
	"X-Cluster-Client-IP",
	"X-Forwarded",
	"Forwarded-For",
	"Forwarded",
	"DO-Connecting-IP" /** Digital ocean app platform */,
	"oxygen-buyer-ip" /** Shopify oxygen platform */,
];

describe(getClientIPAddress, () => {
	describe("Get the IP if it's valid", () => {
		test.each(headerNames)("%s", (headerName) => {
			let headers = new Headers();

			for (let header of headerNames) {
				if (headerName === "Forwarded") {
					headers.set(headerName, serializeForwardedHeader(VALID_IP));
				} else headers.set(header, INVALID_IP);
			}

			if (headerName === "Forwarded") {
				headers.set(headerName, serializeForwardedHeader(VALID_IP));
			} else headers.set(headerName, VALID_IP);

			expect(getClientIPAddress(headers)).toBe(VALID_IP);
		});

		describe("From the first valid matching header", () => {
			test.each(headerNames)("%s", (headerName) => {
				let headers = new Headers();

				for (let header of headerNames) {
					if (headerName === "Forwarded") {
						headers.set(headerName, serializeForwardedHeader(VALID_IP));
					} else headers.set(header, VALID_IP);
				}

				for (let header of headerNames.slice(0, headerNames.indexOf(headerName))) {
					headers.delete(header);
				}
				expect(getClientIPAddress(headers)).toBe(VALID_IP);
			});
		});

		describe("When there are multiple values", () => {
			test.each(headerNames)("%s", (headerName) => {
				let headers = new Headers();
				if (headerName === "Forwarded") return;
				headers.append(headerName, VALID_IP);
				headers.append(headerName, "203.0.113.195");
				headers.append(headerName, "70.41.3.18");
				headers.append(headerName, "150.172.238.178");
				expect(getClientIPAddress(headers)).toBe(VALID_IP);
			});

			describe("Use first valid one", () => {
				test.each(headerNames)("%s", (headerName) => {
					let headers = new Headers();
					if (headerName === "Forwarded") return;
					headers.append(headerName, INVALID_IP);
					headers.append(headerName, VALID_IP);
					headers.append(headerName, "203.0.113.195");
					headers.append(headerName, "70.41.3.18");
					headers.append(headerName, "150.172.238.178");
					expect(getClientIPAddress(headers)).toBe(VALID_IP);
				});
			});
		});
	});

	describe("Get null if IP is invalid", () => {
		test.each(headerNames)("%s", (headerName) => {
			let headers = new Headers();

			if (headerName === "Forwarded") {
				headers.set(headerName, serializeForwardedHeader(INVALID_IP));
			} else headers.set(headerName, INVALID_IP);

			expect(getClientIPAddress(headers)).toBe(null);
		});
	});

	test("Get null if there's no header", () => {
		let headers = new Headers();
		expect(getClientIPAddress(headers)).toBe(null);
	});
});

describe("RFC 7239 Forwarded header", () => {
	test.each([
		["for=192.0.2.60;proto=http;by=203.0.113.43", "192.0.2.60"],
		["for=192.0.2.43, for=198.51.100.17", "192.0.2.43"],
		["For=192.0.2.60", "192.0.2.60"],
		['for="[2001:db8:cafe::17]:4711"', "2001:db8:cafe::17"],
		['for="192.0.2.60:4711"', "192.0.2.60"],
		["for=unknown, for=192.0.2.60", "192.0.2.60"],
	] as const)("%s", (value, expected) => {
		expect(getClientIPAddress(new Headers({ Forwarded: value }))).toBe(expected);
	});

	test("matches for= without regard to case, quotes, or parameter order", () => {
		expect(
			getClientIPAddress(
				new Headers({ Forwarded: 'proto=https; BY=203.0.113.43; FOR="192.0.2.60"' }),
			),
		).toBe("192.0.2.60");
	});

	test("skips unknown and obfuscated identifiers", () => {
		expect(getClientIPAddress(new Headers({ Forwarded: "for=unknown" }))).toBe(null);
		expect(getClientIPAddress(new Headers({ Forwarded: 'for="unknown"' }))).toBe(null);
		expect(getClientIPAddress(new Headers({ Forwarded: "for=UNKNOWN, for=192.0.2.60" }))).toBe(
			"192.0.2.60",
		);
		expect(getClientIPAddress(new Headers({ Forwarded: "for=_hidden" }))).toBe(null);
		expect(getClientIPAddress(new Headers({ Forwarded: 'for="_gazonk"' }))).toBe(null);
		expect(getClientIPAddress(new Headers({ Forwarded: "for=_secret, for=192.0.2.60" }))).toBe(
			"192.0.2.60",
		);
	});

	test("keeps an unclosed quote from swallowing the next element", () => {
		expect(getClientIPAddress(new Headers({ Forwarded: 'for="10.0.0.1, for=203.0.113.42' }))).toBe(
			"203.0.113.42",
		);
	});

	test("returns the first valid for= when an earlier element is not an address", () => {
		expect(getClientIPAddress(new Headers({ Forwarded: "for=010.0.0.1, for=192.0.2.60" }))).toBe(
			"192.0.2.60",
		);
		expect(getClientIPAddress(new Headers({ Forwarded: "for=10.0.0.1, by=203.0.113.1" }))).toBe(
			"10.0.0.1",
		);
		expect(getClientIPAddress(new Headers({ Forwarded: "proto=https" }))).toBe(null);
		expect(
			getClientIPAddress(new Headers({ Forwarded: 'for="fe80::1%eth0", for=192.0.2.60' })),
		).toBe("192.0.2.60");
	});

	test("reads an unquoted IPv6 address and a bracketed address without a port", () => {
		expect(getClientIPAddress(new Headers({ Forwarded: "for=2001:db8::1" }))).toBe("2001:db8::1");
		expect(getClientIPAddress(new Headers({ Forwarded: 'for="[2001:db8::1]"' }))).toBe(
			"2001:db8::1",
		);
	});
});

describe("address validation", () => {
	test("returns the canonical form of an IPv6 address", () => {
		expect(
			getClientIPAddress(new Headers({ "X-Real-IP": "2001:0db8:85a3:0000:0000:8a2e:0370:7334" })),
		).toBe("2001:db8:85a3::8a2e:370:7334");
		expect(getClientIPAddress(new Headers({ "X-Real-IP": "2001:DB8::1" }))).toBe("2001:db8::1");
	});

	test("accepts a bracketed IPv6 address", () => {
		expect(getClientIPAddress(new Headers({ "X-Real-IP": "[::1]" }))).toBe("::1");
	});

	test.each([
		"unknown",
		"",
		"10.0.0",
		"example.com",
		"010.0.0.1",
		"127.0.0.01",
		"fe80::1%eth0",
		"0x7f.0.0.1",
	])("returns null for the malformed header %j", (value) => {
		expect(getClientIPAddress(new Headers({ "X-Real-IP": value }))).toBe(null);
	});

	test("trims surrounding whitespace", () => {
		expect(getClientIPAddress(new Headers({ "X-Real-IP": " 192.168.0.1 " }))).toBe("192.168.0.1");
	});
});

describe("comma-separated list headers", () => {
	test("drops a port and keeps the first valid address", () => {
		expect(getClientIPAddress(new Headers({ "X-Forwarded-For": "203.0.113.42:4711" }))).toBe(
			"203.0.113.42",
		);
		expect(getClientIPAddress(new Headers({ "X-Forwarded-For": "[2001:db8::1]:4711" }))).toBe(
			"2001:db8::1",
		);
		expect(getClientIPAddress(new Headers({ "X-Forwarded-For": "2001:db8::1" }))).toBe(
			"2001:db8::1",
		);
		expect(
			getClientIPAddress(new Headers({ "X-Forwarded-For": "10.0.0.1:443, 203.0.113.42" })),
		).toBe("10.0.0.1");
	});

	test("skips entries that are not addresses", () => {
		expect(getClientIPAddress(new Headers({ "X-Forwarded-For": "unknown, 203.0.113.42" }))).toBe(
			"203.0.113.42",
		);
		expect(getClientIPAddress(new Headers({ "X-Forwarded-For": "_hidden, 203.0.113.42" }))).toBe(
			"203.0.113.42",
		);
		expect(getClientIPAddress(new Headers({ "X-Forwarded-For": "10.0.0.1, unknown" }))).toBe(
			"10.0.0.1",
		);
		expect(getClientIPAddress(new Headers({ "X-Forwarded-For": "203.0.113.42:port" }))).toBe(null);
		expect(getClientIPAddress(new Headers({ "X-Forwarded-For": "10.0.0.1, " }))).toBe("10.0.0.1");
	});

	test("prefers X-Forwarded-For over Forwarded when both are present", () => {
		let headers = new Headers({
			Forwarded: "for=10.0.0.1",
			"X-Forwarded-For": "203.0.113.42",
		});
		expect(getClientIPAddress(headers)).toBe("203.0.113.42");
	});
});

describe("Cloudflare Workers", () => {
	function cloudflareRequest(init: HeadersInit): Request {
		let request = new Request("https://example.com", { headers: init });
		Object.defineProperty(request, "cf", { value: { country: "US" } });
		return request;
	}

	test("reads CF-Connecting-IP and ignores every other header", () => {
		let request = cloudflareRequest({
			"CF-Connecting-IP": "203.0.113.42",
			"X-Client-IP": "10.0.0.1",
		});
		expect(getClientIPAddress(request)).toBe("203.0.113.42");
	});

	test("returns null without CF-Connecting-IP instead of trusting another header", () => {
		let request = cloudflareRequest({ "X-Real-IP": "10.0.0.1", "X-Forwarded-For": "10.0.0.2" });
		expect(getClientIPAddress(request)).toBe(null);
	});

	test("returns null when CF-Connecting-IP is not an address", () => {
		let request = cloudflareRequest({
			"CF-Connecting-IP": "nope",
			"X-Real-IP": "203.0.113.42",
		});
		expect(getClientIPAddress(request)).toBe(null);
	});

	test("a Request without the cf marker keeps header preference", () => {
		let request = new Request("https://example.com", {
			headers: { "X-Client-IP": "203.0.113.42", "CF-Connecting-IP": "198.51.100.1" },
		});
		expect(getClientIPAddress(request)).toBe("203.0.113.42");
	});
});

function serializeForwardedHeader(ip: string): string {
	return `for=${ip};by=${ip};proto=http;host=${ip}`;
}
