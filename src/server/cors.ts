/**
 * > [!NOTE]
 * > Install using `bunx shadcn@latest add @remix-utils/cors`.
 *
 * The CORS function let you implement CORS headers on your loaders and actions so you can use them as an API for other client-side applications.
 *
 * There are two main ways to use the `cors` function.
 *
 * 1. Use it on each loader/action where you want to enable it.
 * 2. Apply it globally with [`corsMiddleware`](#cors-middleware) in `app/root.tsx`. That covers every route and every response, including responses thrown from loaders and actions.
 *
 * If you want to use it on every loader/action, you can do it like this:
 *
 * ```ts
 * import { cors } from "remix-utils/cors";
 *
 * export async function loader({ request }: Route.LoaderArgs) {
 * 	let data = await getData(request);
 * 	let response = json<LoaderData>(data);
 * 	return await cors(request, response);
 * }
 * ```
 *
 * You could also do the `json` and `cors` call in one line.
 *
 * ```ts
 * import { cors } from "remix-utils/cors";
 *
 * export async function loader({ request }: Route.LoaderArgs) {
 * 	let data = await getData(request);
 * 	return await cors(request, json<LoaderData>(data));
 * }
 * ```
 *
 * And because `cors` mutates the response, you can also call it and later return.
 *
 * ```ts
 * import { cors } from "remix-utils/cors";
 *
 * export async function loader({ request }: Route.LoaderArgs) {
 * 	let data = await getData(request);
 * 	let response = json<LoaderData>(data);
 * 	await cors(request, response); // this mutates the Response object
 * 	return response; // so you can return it here
 * }
 * ```
 *
 * To apply CORS on every route, create a middleware and export it from a server module:
 *
 * ```ts
 * import { createCorsMiddleware } from "remix-utils/middleware/cors";
 *
 * export const [corsMiddleware] = createCorsMiddleware();
 * ```
 *
 * Then add it to the `middleware` array in `app/root.tsx`:
 *
 * ```ts
 * import { corsMiddleware } from "~/middleware/cors.server";
 *
 * export const middleware: Route.MiddlewareFunction[] = [corsMiddleware];
 * ```
 *
 * `corsMiddleware` runs for every request on the routes where it is mounted. Mounted from the root route, it sets CORS headers on responses returned by loaders and actions and on responses those functions throw.
 *
 * > [!IMPORTANT]
 * > `entry.server` only covers document requests and does not handle responses thrown from loaders or actions. `handleRequest` runs for document renders only. `handleDataRequest` only sees single-fetch `.data` requests, and resource routes never pass through either function. A `Response` thrown from a loader or action (for example `throw new Response(...)` or `throw redirect(...)`) is sent without the headers `cors` would add. Use `corsMiddleware` in `app/root.tsx` to apply CORS to every route and every response.
 *
 * See [CORS Middleware](#cors-middleware) to customize `origin`, `methods`, and the other options.
 *
 *
 * Additionally, the `cors` function accepts a `options` object as a third optional argument. These are the options.
 *
 * - `origin`: Configures the **Access-Control-Allow-Origin** CORS header.
 *   Possible values are:
 *   - `true`: Enable CORS for any origin (same as "\*")
 *   - `false`: Don't setup CORS
 *   - `string`: Set to a specific origin, if set to "\*" it will allow any origin
 *   - `RegExp`: Set to a RegExp to match against the origin
 *   - `Array<string | RegExp>`: Set to an array of origins to match against the
 *     string or RegExp
 *   - `Function`: Set to a function that will be called with the request origin
 *     and should return a boolean indicating if the origin is allowed or not.
 *     The default value is `true`.
 * - `methods`: Configures the **Access-Control-Allow-Methods** CORS header.
 *   The default value is `["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE"]`.
 * - `allowedHeaders`: Configures the **Access-Control-Allow-Headers** CORS header.
 * - `exposedHeaders`: Configures the **Access-Control-Expose-Headers** CORS header.
 * - `credentials`: Configures the **Access-Control-Allow-Credentials** CORS header.
 * - `maxAge`: Configures the **Access-Control-Max-Age** CORS header.
 *
 * @author [Sergio Xalambrí](https://sergiodxa.com)
 * @module Server/CORS
 */

type Promisable<T> = T | PromiseLike<T>;

const DEFAULT_OPTIONS: cors.Options = {
	origin: true,
	methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE"],
	allowedHeaders: [],
	exposedHeaders: [],
};

/**
 * @private You should not use this class directly, use the `cors` function instead, or the `createCorsMiddleware`
 */
export class CORS {
	private options: cors.Options;
	constructor(options: cors.Options) {
		// Merge user options with default options
		this.options = Object.assign({}, DEFAULT_OPTIONS, options);
	}

	public async exec(request: Request, response: Response): Promise<Response> {
		let isPreflight = request.method.toLowerCase() === "options";

		await this.configureOrigin(response.headers, request);
		this.configureCredentials(response.headers);
		this.configureExposedHeaders(response.headers);

		if (isPreflight) {
			this.configureMethods(response.headers);
			this.configureAllowedHeaders(response.headers, request);
			this.configureMaxAge(response.headers);

			// waiting for the body
			if (response.status === 204) response.headers.set("Content-Length", "0");
		}

		return response;
	}

	private async resolveOrigin(request: Request) {
		let { origin } = this.options;
		if (typeof origin === "function") {
			return await origin(request.headers.get("origin") ?? "");
		}
		return origin;
	}

	private configureMaxAge(headers: Headers) {
		const { maxAge } = this.options;

		if (!this.isNumber(maxAge)) return headers;

		headers.append("Access-Control-Max-Age", maxAge.toString());

		return headers;
	}

	private configureExposedHeaders(headers: Headers) {
		let exposedHeaders = this.options.exposedHeaders?.join(",");

		if (!this.isString(exposedHeaders) || exposedHeaders === "") return headers;

		headers.append("Access-Control-Expose-Headers", exposedHeaders);

		return null;
	}

	private configureAllowedHeaders(headers: Headers, request: Request) {
		let allowedHeaders = this.options.allowedHeaders?.join(",");

		if (!allowedHeaders) {
			// headers wasn't specified, so reflect the request headers
			let requestHeaders = request.headers.get("Access-Control-Request-Headers");

			if (this.isString(requestHeaders)) allowedHeaders = requestHeaders;

			headers.append("Vary", "Access-Control-Request-Headers");
		}

		if (allowedHeaders && allowedHeaders !== "") {
			headers.append("Access-Control-Allow-Headers", allowedHeaders);
		}

		return headers;
	}

	private configureCredentials(headers: Headers) {
		if (this.options.credentials === true) {
			headers.append("Access-Control-Allow-Credentials", "true");
		}
		return headers;
	}

	private configureMethods(headers: Headers) {
		let methods = this.options.methods?.join(",");

		if (!this.isString(methods)) return headers;

		headers.append("Access-Control-Allow-Methods", methods);

		return headers;
	}

	private async configureOrigin(headers: Headers, request: Request) {
		let origin = await this.resolveOrigin(request);
		let requestOrigin = request.headers.get("origin");

		if (!requestOrigin || origin === false) return headers;

		if (origin === undefined || origin === "*") {
			// allow any origin
			headers.append("Access-Control-Allow-Origin", "*");
			return headers;
		}

		if (this.isString(origin)) {
			// fixed origin
			headers.append("Access-Control-Allow-Origin", origin);
			headers.append("Vary", "Origin");
			return headers;
		}

		if (!this.isOriginAllowed(requestOrigin, origin)) return headers;

		// reflect origin
		headers.append("Access-Control-Allow-Origin", requestOrigin);
		headers.append("Vary", "Origin");

		return headers;
	}

	private isOriginAllowed(origin: string, allowedOrigin: cors.Origin) {
		if (Array.isArray(allowedOrigin)) {
			for (let element of allowedOrigin) {
				if (this.isOriginAllowed(origin, element)) return true;
			}
			return false;
		}

		if (this.isString(allowedOrigin)) {
			return origin === allowedOrigin;
		}

		if (allowedOrigin instanceof RegExp) {
			return allowedOrigin.test(origin);
		}

		return !!allowedOrigin;
	}

	private isString(value: unknown): value is string {
		return typeof value === "string" || value instanceof String;
	}

	private isNumber(value: unknown): value is number {
		return typeof value === "number" || value instanceof Number;
	}
}

/**
 * Setup CORS for a giving Request and Response objects pair using the specified
 * options.
 *
 * The default options are:
 * - origin: true
 * - methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE"]
 * - allowedHeaders: []
 * - exposedHeaders: []
 * - credentials: false
 * - maxAge: 0
 *
 * @param request The Request object
 * @param response The Response object
 * @param options Optional configuration for CORS
 * @returns The same Response object mutated
 *
 * Calling `cors` from `entry.server` only covers document requests. It does
 * not handle responses thrown from loaders or actions. To apply CORS to every
 * route and every response, use `createCorsMiddleware` in `app/root.tsx`.
 *
 * @example
 * // Create a response, then setup CORS for it
 * export async function loader({ request }: Route.LoaderArgs) {
 *   let data = await getData(request);
 *   let response = json<LoaderData>(data);
 *   return await cors(request, response);
 * }
 * @example
 * // Create response and setup CORS in a single line
 * export async function loader({ request }: Route.LoaderArgs) {
 *   let data = await getData(request);
 *   return await cors(request, json<LoaderData>(data));
 * }
 * @example
 * // Pass a configuration object to setup CORS
 * export async function loader({ request }: Route.LoaderArgs) {
 *   let data = await getData(request);
 *   return await cors(request, json<LoaderData>(data), {
 *     origin: "https://example.com"
 *   });
 * }
 * @example
 * // Mutate response and then return it
 * export async function loader({ request }: Route.LoaderArgs) {
 *   let data = await getData(request);
 *   let response = json<LoaderData>(data);
 *   await cors(request, response); // this mutates the Response object
 *   return response;
 * }
 */
export async function cors(
	request: Request,
	response: Response,
	options: cors.Options = DEFAULT_OPTIONS,
): Promise<Response> {
	return new CORS(options).exec(request, response);
}

export namespace cors {
	export type Origin = boolean | string | RegExp | Array<string | RegExp>;

	export interface Options {
		/**
		 * Configures the **Access-Control-Allow-Origin** CORS header.
		 *
		 * Possible values:
		 * - true: Enable CORS for any origin (same as "*")
		 * - false: Don't setup CORS
		 * - string: Set to a specific origin, if set to "*" it will allow any origin
		 * - RegExp: Set to a RegExp to match against the origin
		 * - Array<string | RegExp>: Set to an array of origins to match against the
		 *  string or RegExp
		 * - Function: Set to a function that will be called with the request origin
		 * and should return a boolean indicating if the origin is allowed or not.
		 * @default true
		 */
		origin?: Origin | ((origin: string) => Promisable<Origin>);
		/**
		 * Configures the **Access-Control-Allow-Methods** CORS header.
		 * @default ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE"]
		 */
		methods?: Array<string>;
		/**
		 * Configures the **Access-Control-Allow-Headers** CORS header.
		 * @default []
		 */
		allowedHeaders?: string[];
		/**
		 * Configures the **Access-Control-Expose-Headers** CORS header.
		 * @default []
		 */
		exposedHeaders?: string[];
		/**
		 * Configures the **Access-Control-Allow-Credentials** CORS header.
		 * @default false
		 */
		credentials?: boolean;
		/**
		 * Configures the **Access-Control-Max-Age** CORS header.
		 * @default 0
		 */
		maxAge?: number;
	}
}
