/**
 * > [!NOTE]
 * > Install using `bunx shadcn@latest add @remix-utils/get-client-ip-address`.
 *
 * > [!NOTE]
 * > This depends on `@sdxc/ip` and `@sdxc/result`.
 *
 * > [!WARNING]
 * > **Breaking change in v11.** `getClientIPAddress` returns an `IP` from `@sdxc/ip`, or `null`. It no longer returns a `string`. Call `ip.toString()` for the canonical text.
 *
 * > [!WARNING]
 * > **Breaking change in v11.** Every single-address header on the request must name the same address. `Forwarded`, `X-Forwarded-For`, and `X-Vercel-Forwarded-For` are read only when none of those headers are present, and only the rightmost entry is used, because that is the address the nearest proxy appended. A conflict, a malformed value, or no usable header returns `null`. A client can make the result `null` by adding a header. It cannot choose a different address. `HTTP-X-Forwarded-For`, `X-Forwarded`, and `Forwarded-For` are no longer read.
 *
 * This function receives a Request or Headers object and returns the client IP your proxy or edge reported.
 *
 * ```ts
 * import { getClientIPAddress } from "remix-utils/get-client-ip-address";
 *
 * export async function loader({ request }: Route.LoaderArgs) {
 * 	let ip = getClientIPAddress(request); // IP | null
 * 	let address = ip?.toString() ?? null;
 * }
 * ```
 *
 * On Cloudflare Workers, a request whose runtime set `cf` is answered only from `CF-Connecting-IP`.
 *
 * Single-address headers, which must all agree:
 *
 * - CF-Connecting-IP
 * - Fly-Client-IP
 * - Fastly-Client-IP
 * - True-Client-IP
 * - X-Azure-ClientIP
 * - DO-Connecting-IP
 * - Oxygen-Buyer-IP
 * - X-Nf-Client-Connection-IP
 * - X-AppEngine-User-IP
 * - CloudFront-Viewer-Address
 * - X-Envoy-External-Address
 * - X-Real-IP
 * - X-Client-IP
 * - X-Cluster-Client-IP
 *
 * Forwarded lists, read from the right when no single-address header is present:
 *
 * - Forwarded
 * - X-Forwarded-For
 * - X-Vercel-Forwarded-For
 *
 * `Forwarded` follows [RFC 7239](https://datatracker.ietf.org/doc/html/rfc7239#section-4). `for` is case-insensitive, quotes and IPv6 brackets are removed, and a trailing port is dropped. `unknown` and obfuscated identifiers are not addresses. The list is split on every comma, so a quote opened in one element cannot swallow the next.
 *
 * `CloudFront-Viewer-Address` always ends in the viewer's port, including after an unbracketed IPv6 address, so that port is removed. An address without a port is rejected.
 *
 * Addresses are parsed with `@sdxc/ip`. Leading-zero IPv4, zone identifiers, and anything that is not exactly one address are rejected. The `IP` prints as canonical text, so one address has one spelling.
 *
 * > [!WARNING]
 * > Headers are trustworthy only behind a proxy that sets them and strips the ones the client sent. On a server exposed directly to the internet, treat the result as a hint. On local development the function is most likely to return `null`, because the browser does not send these headers.
 *
 * @author [Sergio Xalambrí](https://sergiodxa.com)
 * @module Server/Get Client IP Address
 */
import { IP } from "@sdxc/ip";
import { isSuccess } from "@sdxc/result";

/**
 * Headers that hosting platforms and proxies set to the connecting client's
 * address, each carrying exactly one address (CloudFront's with a port).
 */
export const CLIENT_IP_HEADERS = Object.freeze([
	"CF-Connecting-IP",
	"Fly-Client-IP",
	"Fastly-Client-IP",
	"True-Client-IP",
	"X-Azure-ClientIP",
	"DO-Connecting-IP",
	"Oxygen-Buyer-IP",
	"X-Nf-Client-Connection-IP",
	"X-AppEngine-User-IP",
	"CloudFront-Viewer-Address",
	"X-Envoy-External-Address",
	"X-Real-IP",
	"X-Client-IP",
	"X-Cluster-Client-IP",
] as const);

/**
 * Headers every proxy appends to, read from the right because the entries on
 * the left are whatever the client wrote.
 */
export const FORWARDED_HEADERS = Object.freeze([
	"Forwarded",
	"X-Forwarded-For",
	"X-Vercel-Forwarded-For",
] as const);

/**
 * Returns the client's address from the header the platform set.
 *
 * On Cloudflare Workers, whose runtime marks the request with `cf`, only
 * `CF-Connecting-IP` counts. Elsewhere every header in `CLIENT_IP_HEADERS` the
 * request carries must name the same address, and only without any of them
 * does the last entry of `Forwarded`, `X-Forwarded-For`, or
 * `X-Vercel-Forwarded-For` answer. A conflict, a malformed value, or no header
 * at all answers `null`.
 *
 * @returns The parsed address, or `null` when no single address can be trusted.
 */
export function getClientIPAddress(headers: Headers): IP | null;
export function getClientIPAddress(request: Request): IP | null;
export function getClientIPAddress(source: Request | Headers): IP | null {
	if (source instanceof Request && hasCloudflareMarker(source)) {
		return parse(source.headers.get("CF-Connecting-IP"));
	}
	let headers = source instanceof Request ? source.headers : source;
	let direct = agreed(CLIENT_IP_HEADERS.map((name) => singleAddress(headers, name)));
	if (direct !== undefined) return direct;
	let forwarded = agreed(
		FORWARDED_HEADERS.map((name) =>
			lastEntry(headers.get(name), name === "Forwarded" ? forwardedFor : (entry) => entry),
		),
	);
	return forwarded ?? null;
}

/** Whether the runtime marked this request the way Cloudflare Workers does. */
function hasCloudflareMarker(request: Request): boolean {
	return Boolean(Reflect.get(request, "cf"));
}

/**
 * Reads a single-address header. `CloudFront-Viewer-Address` always ends in the
 * viewer's port, after an unbracketed IPv6 address too, so its last colon
 * group is dropped.
 */
function singleAddress(headers: Headers, name: string): string | null {
	let value = headers.get(name);
	if (value === null || name !== "CloudFront-Viewer-Address") return value;
	let match = /^(.+):\d{1,5}$/.exec(value);
	return match?.[1] ?? "";
}

/**
 * Answers the one address every present value names, `null` when they disagree
 * or one is malformed, and `undefined` when no value is present.
 */
function agreed(values: (string | null)[]): IP | null | undefined {
	let found: IP | undefined;
	for (let value of values) {
		if (value === null) continue;
		let ip = parse(value);
		if (ip === null || (found && !found.equals(ip))) return null;
		found = ip;
	}
	return found;
}

/**
 * Reads the address the nearest proxy appended to a list header, port dropped.
 * The list is split on every comma, so a quote a client opens in its own entry
 * cannot reach across into the proxy's.
 */
function lastEntry(value: string | null, read: (entry: string) => string | null): string | null {
	if (value === null) return null;
	let address = read(value.slice(value.lastIndexOf(",") + 1));
	return address === null ? "" : withoutPort(address.trim());
}

/** Parses text into an `IP`, answering `null` for anything that is not exactly one address. */
function parse(text: string | null): IP | null {
	if (text === null) return null;
	let ip = IP.parse(text);
	return isSuccess(ip) ? ip.data : null;
}

/** Reads the `for` parameter of one RFC 7239 `Forwarded` element, unquoted. */
function forwardedFor(element: string): string | null {
	for (let pair of element.split(";")) {
		let [key, ...rest] = pair.split("=");
		if (key?.trim().toLowerCase() !== "for") continue;
		let value = rest.join("=").trim();
		if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
			value = value.slice(1, -1);
		}
		return value;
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
