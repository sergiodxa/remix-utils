/**
 * > [!NOTE]
 * > Install using `bunx shadcn@latest add @remix-utils/safe-redirect`.
 *
 * When performing a redirect, if the URL is user provided we can't trust it, if you do you're opening a vulnerability to phishing scam by allowing bad actors to redirect the user to malicious websites.
 *
 * ```
 * https://remix.utills/?redirectTo=https://malicious.app
 * ```
 *
 * To help you prevent this Remix Utils gives you a `safeRedirect` function which can be used to check if the URL is "safe".
 *
 * > [!NOTE]
 * > In this context, safe means a pathname inside the same app: it starts with `/` but not `//` or `/\`, it does not contain `..`, and it does not contain ASCII control characters. Browsers strip tab and newline before parsing a URL, so `/\t/evil.example` would otherwise become the protocol-relative URL `//evil.example`.
 *
 * ```ts
 * import { safeRedirect } from "remix-utils/safe-redirect";
 *
 * export async function loader({ request }: Route.LoaderArgs) {
 * 	let { searchParams } = new URL(request.url);
 * 	let redirectTo = searchParams.get("redirectTo");
 * 	return redirect(safeRedirect(redirectTo, "/home"));
 * }
 * ```
 *
 * The second argumento of `safeRedirect` is the default redirect which by when not configured is `/`, this lets you tell `safeRedirect` where to redirect the user if the value is not safe.
 *
 * @author [Sergio Xalambrí](https://sergiodxa.com)
 * @module Server/Safe Redirect
 */
const DEFAULT_REDIRECT = "/";

// ASCII C0 controls and DEL. Browsers remove tab, LF, and CR anywhere in a
// URL before parsing it (WHATWG URL Standard), so "/\t/evil.example" becomes
// the protocol-relative URL "//evil.example". Other controls are rejected so
// they cannot be smuggled into a Location header.
function containsAsciiControl(value: string) {
	for (let char of value) {
		let code = char.charCodeAt(0);
		if (code <= 0x1f || code === 0x7f) return true;
	}
	return false;
}

// Fixed base used only to ask the URL parser whether `value` stays on the
// same origin. Protocol-relative URLs are rejected separately, because this
// base is not the caller's origin.
const REDIRECT_BASE = "https://safe-redirect.invalid";

function isSameOriginPath(value: string) {
	if (
		!value.startsWith("/") ||
		value.startsWith("//") ||
		value.startsWith("/\\") ||
		value.includes("..") ||
		containsAsciiControl(value)
	) {
		return false;
	}

	try {
		return new URL(value, REDIRECT_BASE).origin === REDIRECT_BASE;
	} catch {
		return false;
	}
}

/**
 * This should be used any time the redirect path is user-provided
 * (Like the query string on our login/signup pages). This avoids
 * open-redirect vulnerabilities.
 * @param {string} to The redirect destination
 * @param {string} defaultRedirect The redirect to use if the to is unsafe.
 * @license MIT
 * @author https://github.com/jacob-ebey
 */
export function safeRedirect(
	to: FormDataEntryValue | string | null | undefined,
	defaultRedirect: string = DEFAULT_REDIRECT,
) {
	if (!to || typeof to !== "string") return defaultRedirect;

	let trimmedTo = to.trim();
	if (!isSameOriginPath(trimmedTo)) return defaultRedirect;

	return trimmedTo;
}
