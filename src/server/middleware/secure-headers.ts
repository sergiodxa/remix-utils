/**
 * > [!NOTE]
 * > Install using `bunx shadcn@latest add @remix-utils/middleware-secure-headers`.
 *
 * The secure headers middleware simplifies the setup of security headers. Inspired in part by the version from [Hono `secureHeaders` middleware](https://hono.dev/docs/middleware/builtin/secure-headers).
 *
 * ```ts
 * import { createSecureHeadersMiddleware } from "remix-utils/middleware/secure-headers";
 *
 * export const [secureHeadersMiddleware] = createSecureHeadersMiddleware();
 * ```
 *
 * To use it, you need to add it to the `middleware` array in your `app/root.tsx` file.
 *
 * ```ts
 * import { secureHeadersMiddleware } from "~/middleware/secure-headers.server";
 * export const middleware: Route.MiddlewareFunction[] = [secureHeadersMiddleware];
 * ```
 *
 * Now, every response will have the security header responses.
 *
 * The secure headers middleware middleware can be customized by passing an options object to the `createSecureHeadersMiddleware` function.
 *
 * The options let's you configure the headers key values. [More info here](https://hono.dev/docs/middleware/builtin/secure-headers#supported-options).
 *
 * ##### CSP nonce
 *
 * Put `NONCE` in a `contentSecurityPolicy` or `contentSecurityPolicyReportOnly` source list to allow scripts or styles with a per-request nonce. On each request the middleware generates a nonce, replaces every `NONCE` with `'nonce-<value>'` in the CSP header, and stores the raw value in the Router context.
 *
 * The default nonce is 16 bytes from `crypto.getRandomValues`, encoded as base64. Every directive that includes `NONCE` during that request receives the same value, including both the enforcing and report-only policies.
 *
 * ```ts
 * import { createSecureHeadersMiddleware, NONCE } from "remix-utils/middleware/secure-headers";
 *
 * export const [secureHeadersMiddleware, getSecureHeadersNonce] = createSecureHeadersMiddleware({
 * 	contentSecurityPolicy: {
 * 		defaultSrc: ["'self'"],
 * 		scriptSrc: [NONCE, "'strict-dynamic'"],
 * 		styleSrc: ["'self'", NONCE],
 * 	},
 * });
 * ```
 *
 * Register `secureHeadersMiddleware` in `app/root.tsx` as shown above. Read the nonce in a loader and pass it through to the document.
 *
 * ```ts
 * import { getSecureHeadersNonce } from "~/middleware/secure-headers.server";
 *
 * export async function loader({ context }: Route.LoaderArgs) {
 * 	let nonce = getSecureHeadersNonce(context);
 * 	return { nonce };
 * }
 * ```
 *
 * ```tsx
 * export default function Root({ loaderData }: Route.ComponentProps) {
 * 	return (
 * 		<html>
 * 			<head>
 * 				<script nonce={loaderData.nonce} src="/app.js" />
 * 			</head>
 * 			<body>
 * 				<Outlet />
 * 			</body>
 * 		</html>
 * 	);
 * }
 * ```
 *
 * `getSecureHeadersNonce(context)` returns the raw nonce, which is the value of the HTML `nonce` attribute. Calling it throws when that request's policy did not include `NONCE`.
 *
 * Pass `nonce` to generate the value yourself. The function runs once per request, and only when a directive includes `NONCE`. Return the raw value. The middleware wraps it as `'nonce-<value>'`.
 *
 * ```ts
 * export const [secureHeadersMiddleware, getSecureHeadersNonce] = createSecureHeadersMiddleware({
 * 	nonce() {
 * 		return crypto.randomUUID();
 * 	},
 * 	contentSecurityPolicy: {
 * 		scriptSrc: [NONCE],
 * 	},
 * });
 * ```
 *
 * @author [Floryan Simar](https://github.com/TheYoxy)
 * @module Middleware/Secure Headers
 */
import type { MiddlewareFunction, RouterContextProvider } from "react-router";
import { createContext } from "react-router";
import type { MiddlewareGetter } from "./utils.js";

/**
 * Secure Headers Middleware for React-router.
 *
 * @param {Partial<SecureHeadersOptions>} [customOptions] - The options for the secure headers middleware.
 * @param {ContentSecurityPolicyOptions} [customOptions.contentSecurityPolicy] - Settings for the Content-Security-Policy header.
 * @param {ContentSecurityPolicyOptions} [customOptions.contentSecurityPolicyReportOnly] - Settings for the Content-Security-Policy-Report-Only header.
 * @param {overridableHeader} [customOptions.crossOriginEmbedderPolicy=false] - Settings for the Cross-Origin-Embedder-Policy header.
 * @param {overridableHeader} [customOptions.crossOriginResourcePolicy=true] - Settings for the Cross-Origin-Resource-Policy header.
 * @param {overridableHeader} [customOptions.crossOriginOpenerPolicy=true] - Settings for the Cross-Origin-Opener-Policy header.
 * @param {overridableHeader} [customOptions.originAgentCluster=true] - Settings for the Origin-Agent-Cluster header.
 * @param {overridableHeader} [customOptions.referrerPolicy=true] - Settings for the Referrer-Policy header.
 * @param {ReportingEndpointOptions[]} [customOptions.reportingEndpoints] - Settings for the Reporting-Endpoints header.
 * @param {ReportToOptions[]} [customOptions.reportTo] - Settings for the Report-To header.
 * @param {overridableHeader} [customOptions.strictTransportSecurity=true] - Settings for the Strict-Transport-Security header.
 * @param {overridableHeader} [customOptions.xContentTypeOptions=true] - Settings for the X-Content-Type-Options header.
 * @param {overridableHeader} [customOptions.xDnsPrefetchControl=true] - Settings for the X-DNS-Prefetch-Control header.
 * @param {overridableHeader} [customOptions.xDownloadOptions=true] - Settings for the X-Download-Options header.
 * @param {overridableHeader} [customOptions.xFrameOptions=true] - Settings for the X-Frame-Options header.
 * @param {overridableHeader} [customOptions.xPermittedCrossDomainPolicies=true] - Settings for the X-Permitted-Cross-Domain-Policies header.
 * @param {overridableHeader} [customOptions.xXssProtection=true] - Settings for the X-XSS-Protection header.
 * @param {boolean} [customOptions.removePoweredBy=true] - Settings for remove X-Powered-By header.
 * @param {PermissionsPolicyOptions} [customOptions.permissionsPolicy] - Settings for the Permissions-Policy header.
 * @param {() => string} [customOptions.nonce] - Generates the raw per-request CSP nonce when a directive includes `NONCE`. Defaults to 16 bytes from `crypto.getRandomValues`, encoded as base64.
 * @returns {[MiddlewareFunction<Response>, MiddlewareGetter<string>]} The secure headers middleware and a getter for the per-request CSP nonce.
 */
export function createSecureHeadersMiddleware(
	customOptions?: createSecureHeadersMiddleware.SecureHeadersOptions,
): createSecureHeadersMiddleware.ReturnType {
	let { nonce: createNonce = generateNonce, ...headerOptions } = customOptions ?? {};
	let options = { ...DEFAULT_OPTIONS, ...headerOptions };
	let usesNonce =
		policyUsesNonce(options.contentSecurityPolicy) ||
		policyUsesNonce(options.contentSecurityPolicyReportOnly);

	function headersForNonce(nonce?: string) {
		let headersToSet = getFilteredHeaders(options);

		if (options.contentSecurityPolicy) {
			headersToSet.push([
				"Content-Security-Policy",
				getCSPDirectives(options.contentSecurityPolicy, nonce),
			]);
		}

		if (options.contentSecurityPolicyReportOnly) {
			headersToSet.push([
				"Content-Security-Policy-Report-Only",
				getCSPDirectives(options.contentSecurityPolicyReportOnly, nonce),
			]);
		}

		if (options.permissionsPolicy && Object.keys(options.permissionsPolicy).length > 0) {
			headersToSet.push([
				"Permissions-Policy",
				getPermissionsPolicyDirectives(options.permissionsPolicy),
			]);
		}

		if (options.reportingEndpoints) {
			headersToSet.push(["Reporting-Endpoints", getReportingEndpoints(options.reportingEndpoints)]);
		}

		if (options.reportTo) {
			headersToSet.push(["Report-To", getReportToOptions(options.reportTo)]);
		}

		return headersToSet;
	}

	// Static policies are built once. A policy that includes NONCE is built per request.
	let staticHeaders = usesNonce ? undefined : headersForNonce();
	// `undefined` is not a usable default: RouterContextProvider treats it as "unset" and throws.
	let nonceContext = createContext<NonNullable<
		SecureHeadersVariables["secureHeadersNonce"]
	> | null>(null);

	return [
		async function secureHeaders({ context }, next) {
			let headersToSet: Array<[string, string]>;

			if (usesNonce) {
				// Store the nonce before next() so loaders can read it while rendering.
				let nonce = createNonce();
				context.set(nonceContext, nonce);
				headersToSet = headersForNonce(nonce);
			} else {
				headersToSet = staticHeaders ?? headersForNonce();
			}

			let response = await next();
			setHeaders(response, headersToSet);

			if (options?.removePoweredBy) {
				response.headers.delete("X-Powered-By");
			}
			return response;
		},

		function getSecureHeadersNonce(context: Readonly<RouterContextProvider>) {
			let nonce = context.get(nonceContext);
			if (nonce == null) {
				throw new Error(
					"No CSP nonce was generated for this request. Include NONCE in a contentSecurityPolicy or contentSecurityPolicyReportOnly directive.",
				);
			}
			return nonce;
		},
	];
}

export namespace createSecureHeadersMiddleware {
	export interface SecureHeadersOptions {
		contentSecurityPolicy?: ContentSecurityPolicyOptions;
		contentSecurityPolicyReportOnly?: ContentSecurityPolicyOptions;
		crossOriginEmbedderPolicy?: overridableHeader;
		crossOriginResourcePolicy?: overridableHeader;
		crossOriginOpenerPolicy?: overridableHeader;
		originAgentCluster?: overridableHeader;
		referrerPolicy?: overridableHeader;
		reportingEndpoints?: Array<ReportingEndpointOptions>;
		reportTo?: Array<ReportToOptions>;
		strictTransportSecurity?: overridableHeader;
		xContentTypeOptions?: overridableHeader;
		xDnsPrefetchControl?: overridableHeader;
		xDownloadOptions?: overridableHeader;
		xFrameOptions?: overridableHeader;
		xPermittedCrossDomainPolicies?: overridableHeader;
		xXssProtection?: overridableHeader;
		removePoweredBy?: boolean;
		permissionsPolicy?: PermissionsPolicyOptions;
		/**
		 * Generates the raw CSP nonce for a request when a directive includes {@link NONCE}.
		 *
		 * Return the nonce value only. The middleware wraps it as `'nonce-<value>'` in the header.
		 * The function runs once per request, and only when `NONCE` is present.
		 *
		 * @default 16 bytes from `crypto.getRandomValues`, encoded as base64
		 */
		nonce?: () => string;
	}

	export type ReturnType = [MiddlewareFunction<Response>, MiddlewareGetter<string>];

	export interface Logger {
		error(...message: string[]): void;
		warn(...message: string[]): void;
		info(...message: string[]): void;
		debug(...message: string[]): void;
	}
}

// https://github.com/w3c/webappsec-permissions-policy/blob/main/features.md

type PermissionsPolicyDirective = StandardizedFeatures | ProposedFeatures | ExperimentalFeatures;

/**
 * These features have been declared in a published version of the respective
 * specification.
 */
type StandardizedFeatures =
	| "accelerometer"
	| "ambientLightSensor"
	| "attributionReporting"
	| "autoplay"
	| "battery"
	| "bluetooth"
	| "camera"
	| "chUa"
	| "chUaArch"
	| "chUaBitness"
	| "chUaFullVersion"
	| "chUaFullVersionList"
	| "chUaMobile"
	| "chUaModel"
	| "chUaPlatform"
	| "chUaPlatformVersion"
	| "chUaWow64"
	| "computePressure"
	| "crossOriginIsolated"
	| "directSockets"
	| "displayCapture"
	| "encryptedMedia"
	| "executionWhileNotRendered"
	| "executionWhileOutOfViewport"
	| "fullscreen"
	| "geolocation"
	| "gyroscope"
	| "hid"
	| "identityCredentialsGet"
	| "idleDetection"
	| "keyboardMap"
	| "magnetometer"
	| "microphone"
	| "midi"
	| "navigationOverride"
	| "payment"
	| "pictureInPicture"
	| "publickeyCredentialsGet"
	| "screenWakeLock"
	| "serial"
	| "storageAccess"
	| "syncXhr"
	| "usb"
	| "webShare"
	| "windowManagement"
	| "xrSpatialTracking";

/**
 * These features have been proposed, but the definitions have not yet been
 * integrated into their respective specs.
 */
type ProposedFeatures =
	| "clipboardRead"
	| "clipboardWrite"
	| "gemepad"
	| "sharedAutofill"
	| "speakerSelection";

/**
 * These features generally have an explainer only, but may be available for
 * experimentation by web developers.
 */
type ExperimentalFeatures =
	| "allScreensCapture"
	| "browsingTopics"
	| "capturedSurfaceControl"
	| "conversionMeasurement"
	| "digitalCredentialsGet"
	| "focusWithoutUserActivation"
	| "joinAdInterestGroup"
	| "localFonts"
	| "runAdAuction"
	| "smartCard"
	| "syncScript"
	| "trustTokenRedemption"
	| "unload"
	| "verticalScroll";

/**
 * Placeholder for a per-request Content-Security-Policy nonce.
 *
 * Add it to a source list such as `scriptSrc` or `styleSrc`. On each request the
 * middleware replaces it with `'nonce-<base64>'` and stores the raw value for
 * `getSecureHeadersNonce`, the getter returned with the middleware.
 */
export const NONCE = Symbol("remix-utils.secure-headers.nonce");

/**
 * Per-request values read from the secure headers middleware.
 *
 * `secureHeadersNonce` is set when a CSP directive includes {@link NONCE}.
 * Read it with the getter returned by {@link createSecureHeadersMiddleware}.
 */
export interface SecureHeadersVariables {
	secureHeadersNonce?: string;
}

type ContentSecurityPolicySource = string | typeof NONCE;

type ContentSecurityPolicyOptionValue = Array<ContentSecurityPolicySource>;

interface ContentSecurityPolicyOptions {
	defaultSrc?: ContentSecurityPolicyOptionValue;
	baseUri?: ContentSecurityPolicyOptionValue;
	childSrc?: ContentSecurityPolicyOptionValue;
	connectSrc?: ContentSecurityPolicyOptionValue;
	fontSrc?: ContentSecurityPolicyOptionValue;
	formAction?: ContentSecurityPolicyOptionValue;
	frameAncestors?: ContentSecurityPolicyOptionValue;
	frameSrc?: ContentSecurityPolicyOptionValue;
	imgSrc?: ContentSecurityPolicyOptionValue;
	manifestSrc?: ContentSecurityPolicyOptionValue;
	mediaSrc?: ContentSecurityPolicyOptionValue;
	objectSrc?: ContentSecurityPolicyOptionValue;
	reportTo?: string;
	sandbox?: ContentSecurityPolicyOptionValue;
	scriptSrc?: ContentSecurityPolicyOptionValue;
	scriptSrcAttr?: ContentSecurityPolicyOptionValue;
	scriptSrcElem?: ContentSecurityPolicyOptionValue;
	styleSrc?: ContentSecurityPolicyOptionValue;
	styleSrcAttr?: ContentSecurityPolicyOptionValue;
	styleSrcElem?: ContentSecurityPolicyOptionValue;
	upgradeInsecureRequests?: ContentSecurityPolicyOptionValue;
	workerSrc?: ContentSecurityPolicyOptionValue;
}

interface ReportToOptions {
	group: string;
	max_age: number;
	endpoints: Array<ReportToEndpoint>;
}

interface ReportToEndpoint {
	url: string;
}

interface ReportingEndpointOptions {
	name: string;
	url: string;
}

type PermissionsPolicyValue = "*" | "self" | "src" | "none" | (string & {});

type PermissionsPolicyOptions = Partial<
	Record<PermissionsPolicyDirective, Array<PermissionsPolicyValue> | boolean>
>;

type overridableHeader = boolean | string;

type HeadersMap = {
	[key in keyof createSecureHeadersMiddleware.SecureHeadersOptions]: [string, string];
};

const HEADERS_MAP: HeadersMap = {
	crossOriginEmbedderPolicy: ["Cross-Origin-Embedder-Policy", "require-corp"],
	crossOriginResourcePolicy: ["Cross-Origin-Resource-Policy", "same-origin"],
	crossOriginOpenerPolicy: ["Cross-Origin-Opener-Policy", "same-origin"],
	originAgentCluster: ["Origin-Agent-Cluster", "?1"],
	referrerPolicy: ["Referrer-Policy", "no-referrer"],
	strictTransportSecurity: ["Strict-Transport-Security", "max-age=15552000; includeSubDomains"],
	xContentTypeOptions: ["X-Content-Type-Options", "nosniff"],
	xDnsPrefetchControl: ["X-DNS-Prefetch-Control", "off"],
	xDownloadOptions: ["X-Download-Options", "noopen"],
	xFrameOptions: ["X-Frame-Options", "SAMEORIGIN"],
	xPermittedCrossDomainPolicies: ["X-Permitted-Cross-Domain-Policies", "none"],
	xXssProtection: ["X-XSS-Protection", "0"],
};

const DEFAULT_OPTIONS: createSecureHeadersMiddleware.SecureHeadersOptions = {
	crossOriginEmbedderPolicy: false,
	crossOriginResourcePolicy: true,
	crossOriginOpenerPolicy: true,
	originAgentCluster: true,
	referrerPolicy: true,
	strictTransportSecurity: true,
	xContentTypeOptions: true,
	xDnsPrefetchControl: true,
	xDownloadOptions: true,
	xFrameOptions: true,
	xPermittedCrossDomainPolicies: true,
	xXssProtection: true,
	removePoweredBy: true,
	permissionsPolicy: {},
};

function getFilteredHeaders(
	options: createSecureHeadersMiddleware.SecureHeadersOptions,
): Array<[string, string]> {
	return Object.entries(HEADERS_MAP)
		.filter(([key]) => options[key as keyof createSecureHeadersMiddleware.SecureHeadersOptions])
		.map(([key, defaultValue]) => {
			let overrideValue = options[key as keyof createSecureHeadersMiddleware.SecureHeadersOptions];
			return typeof overrideValue === "string" ? [defaultValue[0], overrideValue] : defaultValue;
		});
}

function policyUsesNonce(policy: ContentSecurityPolicyOptions | undefined) {
	if (!policy) return false;
	for (let value of Object.values(policy)) {
		if (!Array.isArray(value)) continue;
		for (let source of value) {
			if (source === NONCE) return true;
		}
	}
	return false;
}

/**
 * 16 random bytes, standard base64. CSP nonce-source allows this alphabet.
 */
function generateNonce() {
	let bytes = new Uint8Array(16);
	crypto.getRandomValues(bytes);
	let binary = "";
	for (let byte of bytes) binary += String.fromCharCode(byte);
	return btoa(binary);
}

function formatCspSource(source: string | typeof NONCE, nonce: string | undefined) {
	if (source !== NONCE) return source;
	if (nonce == null) {
		throw new Error("CSP directive includes NONCE, but no nonce was generated for this request.");
	}
	return `'nonce-${nonce}'`;
}

function getCSPDirectives(
	contentSecurityPolicy: ContentSecurityPolicyOptions,
	nonce?: string,
): string {
	let resultValues: Array<string> = [];

	for (let [directive, value] of Object.entries(contentSecurityPolicy)) {
		let valueArray = Array.isArray(value) ? value : [value];
		resultValues.push(
			directive.replace(/[A-Z]+(?![a-z])|[A-Z]/g, (match, offset) =>
				offset ? `-${match.toLowerCase()}` : match.toLowerCase(),
			),
			...valueArray.flatMap((source) => [" ", formatCspSource(source, nonce)]),
			"; ",
		);
	}
	resultValues.pop();

	return resultValues.join("");
}

function getPermissionsPolicyDirectives(policy: PermissionsPolicyOptions): string {
	return Object.entries(policy)
		.map(([directive, value]) => {
			let kebabDirective = camelToKebab(directive);

			if (typeof value === "boolean") {
				return `${kebabDirective}=${value ? "*" : "none"}`;
			}

			if (Array.isArray(value)) {
				if (value.length === 0) {
					return `${kebabDirective}=()`;
				}
				if (value.length === 1 && (value[0] === "*" || value[0] === "none")) {
					return `${kebabDirective}=${value[0]}`;
				}
				let allowlist = value.map((item) => (["self", "src"].includes(item) ? item : `"${item}"`));
				return `${kebabDirective}=(${allowlist.join(" ")})`;
			}

			return "";
		})
		.filter(Boolean)
		.join(", ");
}

function camelToKebab(str: string): string {
	return str.replace(/([a-z\d])([A-Z])/g, "$1-$2").toLowerCase();
}

function getReportingEndpoints(
	reportingEndpoints: createSecureHeadersMiddleware.SecureHeadersOptions["reportingEndpoints"] = [],
): string {
	return reportingEndpoints.map((endpoint) => `${endpoint.name}="${endpoint.url}"`).join(", ");
}

function getReportToOptions(
	reportTo: createSecureHeadersMiddleware.SecureHeadersOptions["reportTo"] = [],
): string {
	return reportTo.map((option) => JSON.stringify(option)).join(", ");
}

function setHeaders(response: Response, headersToSet: Array<[string, string]>) {
	for (let [header, value] of headersToSet) {
		response.headers.set(header, value);
	}
}
