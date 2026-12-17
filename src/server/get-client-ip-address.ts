/**
 * > [!NOTE]
 * > Install using `bunx shadcn@latest add @remix-utils/get-client-ip-address`.
 *
 * > [!NOTE]
 * > This depends on `@sdxc/ip` and `@sdxc/result`.
 *
 * This function receives a Request or Headers objects and will try to get the IP address of the client (the user) who originated the request.
 *
 * ```ts
 * import { getClientIPAddress } from "remix-utils/get-client-ip-address";
 *
 * export async function loader({ request }: Route.LoaderArgs) {
 * 	// using the request
 * 	let ipAddress = getClientIPAddress(request);
 * 	// or using the headers
 * 	let ipAddress = getClientIPAddress(request.headers);
 * }
 * ```
 *
 * If it can't find he IP address the return value will be `null`. Remember to check if it was able to find it before using it.
 *
 * The function uses the following list of headers, in order of preference:
 *
 * - X-Client-IP
 * - X-Forwarded-For
 * - HTTP-X-Forwarded-For
 * - Fly-Client-IP
 * - CF-Connecting-IP
 * - Fastly-Client-Ip
 * - True-Client-Ip
 * - X-Real-IP
 * - X-Cluster-Client-IP
 * - X-Forwarded
 * - Forwarded-For
 * - Forwarded
 * - DO-Connecting-IP
 * - oxygen-buyer-ip
 *
 * When a header is found that contains a valid IP address, it will return without checking the other headers.
 *
 * `Forwarded` is read per [RFC 7239](https://datatracker.ietf.org/doc/html/rfc7239#section-4). The value is split on commas first, then on semicolons, and `for` is matched without regard to case. Quotes, IPv6 brackets, and a trailing port are removed before the address is checked. `unknown` and obfuscated identifiers (tokens that start with `_`) are skipped. A quote opened in one element cannot swallow the next one.
 *
 * Every candidate is parsed with `@sdxc/ip` and returned in canonical form. A leading-zero IPv4 address, a zone identifier, or any other value that is not exactly one address is rejected.
 *
 * On Cloudflare Workers, a `Request` whose runtime set `cf` is answered only from `CF-Connecting-IP`. Other headers on that request are ignored.
 *
 * > [!WARNING]
 * > On local development the function is most likely to return `null`. This is because the browser doesn't send any of the above headers, if you want to simulate those headers you will need to either add it to the request Remix receives in your HTTP server or run a reverse proxy like NGINX that can add them for you.
 *
 * @author [Sergio Xalambrí](https://sergiodxa.com)
 * @module Server/Get Client IP Address
 */
import { IP } from "@sdxc/ip";
import { isSuccess } from "@sdxc/result";
import { getHeaders } from "./get-headers.js";

/**
 * This is the list of headers, in order of preference, that will be used to
 * determine the client's IP address.
 */
const headerNames = Object.freeze([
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
] as const);

/**
 * Get the IP address of the client sending a request.
 *
 * It receives the Request object or the headers object and use it to get the
 * IP address from one of the following headers in order.
 *
 * - X-Client-IP
 * - X-Forwarded-For
 * - HTTP-X-Forwarded-For
 * - Fly-Client-IP
 * - CF-Connecting-IP
 * - Fastly-Client-Ip
 * - True-Client-Ip
 * - X-Real-IP
 * - X-Cluster-Client-IP
 * - X-Forwarded
 * - Forwarded-For
 * - Forwarded
 * - DO-Connecting-IP
 * - oxygen-buyer-ip
 *
 * If the IP address is valid, it will be returned. Otherwise, null will be
 * returned.
 *
 * If the header values contains more than one IP address, the first valid one
 * will be returned.
 *
 * On Cloudflare Workers, where the runtime marks the request with `cf`, only
 * `CF-Connecting-IP` is trusted.
 */
export function getClientIPAddress(headers: Headers): string | null;
export function getClientIPAddress(request: Request): string | null;
export function getClientIPAddress(requestOrHeaders: Request | Headers): string | null {
	if (requestOrHeaders instanceof Request) {
		let cloudflareAddress = readCloudflareAddress(requestOrHeaders);
		if (cloudflareAddress !== undefined) return cloudflareAddress;
	}

	let headers = getHeaders(requestOrHeaders);

	for (let headerName of headerNames) {
		let value = headers.get(headerName);
		if (value === null) continue;

		let candidates = headerName === "Forwarded" ? forwardedAddresses(value) : listAddresses(value);
		for (let candidate of candidates) {
			let address = parseAddress(candidate);
			if (address !== null) return address;
		}
	}

	return null;
}

/**
 * On Cloudflare Workers the runtime sets `cf` and `CF-Connecting-IP` to the
 * address that actually connected. `undefined` means this is not that request,
 * so the other headers are still considered. `null` means it is, and that
 * header is missing or not an address, so a client-supplied header cannot
 * replace it.
 */
function readCloudflareAddress(request: Request): string | null | undefined {
	let marker: unknown = Reflect.get(request, "cf");
	if (!marker) return undefined;
	return parseAddress(request.headers.get("CF-Connecting-IP"));
}

/**
 * Reads every address in a comma-separated list. The list is split on every
 * comma before any other punctuation is interpreted, and a trailing port is
 * dropped (`192.0.2.1:4711`, `[2001:db8::1]:4711`).
 */
function listAddresses(value: string): string[] {
	return value.split(",").map((entry) => withoutPort(entry.trim()));
}

/**
 * Reads the `for` parameter of each RFC 7239 `Forwarded` element, in order.
 * Elements are separated on commas first, so a quote a client opens in its own
 * element cannot reach across into the next one.
 */
function forwardedAddresses(value: string): string[] {
	let addresses: string[] = [];
	for (let element of value.split(",")) {
		let node = forwardedNode(element);
		if (node === null) continue;
		addresses.push(withoutPort(node));
	}
	return addresses;
}

/** Reads the `for` parameter of one `Forwarded` element, unquoted. */
function forwardedNode(element: string): string | null {
	for (let pair of element.split(";")) {
		let [key, ...rest] = pair.split("=");
		if (key?.trim().toLowerCase() !== "for") continue;

		let node = rest.join("=").trim();
		if (node.length >= 2 && node.startsWith('"') && node.endsWith('"')) {
			node = node.slice(1, -1).trim();
		}

		// RFC 7239: `unknown` and an obfuscated identifier (`_` + token) are not addresses.
		if (node.length === 0 || node.toLowerCase() === "unknown" || node.startsWith("_")) {
			return null;
		}
		return node;
	}
	return null;
}

/**
 * Drops the port a proxy may append to a list entry (`192.0.2.1:4711`,
 * `[2001:db8::1]:4711`), keeping a bare IPv6 address whole.
 */
function withoutPort(text: string): string {
	let bracketed = /^(\[[^\]]+\])(?::\d+)?$/.exec(text);
	if (bracketed?.[1]) return bracketed[1];
	let v4 = /^([\d.]+):\d+$/.exec(text);
	if (v4?.[1]) return v4[1];
	return text;
}

/** Parses text into one canonical address, or `null` when it is not exactly one. */
function parseAddress(text: string | null): string | null {
	if (text === null) return null;
	let parsed = IP.parse(text);
	return isSuccess(parsed) ? parsed.data.toString() : null;
}
