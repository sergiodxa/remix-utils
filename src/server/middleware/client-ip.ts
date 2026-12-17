/**
 * > [!NOTE]
 * > Install using `bunx shadcn@latest add @remix-utils/middleware-client-ip`.
 *
 * > [!NOTE]
 * > This depends on `@sdxc/ip`, `@sdxc/result`, and React Router.
 *
 * The client IP middleware reads the address your proxy or edge reported and stores the `IP` in the router context.
 *
 * ```ts
 * import { createClientIPMiddleware } from "remix-utils/middleware/client-ip";
 *
 * export const [clientIPMiddleware, getClientIP] = createClientIPMiddleware();
 * ```
 *
 * To use it, add it to the `middleware` array in your `app/root.tsx` file.
 *
 * ```ts
 * import { clientIPMiddleware } from "~/middleware/client-ip.server";
 *
 * export const middleware: Route.MiddlewareFunction[] = [clientIPMiddleware];
 * ```
 *
 * Then read the address in a loader or action. It is an `IP` from `@sdxc/ip`, or `null` when no single address can be trusted.
 *
 * ```ts
 * import { getClientIP } from "~/middleware/client-ip.server";
 *
 * export async function loader({ context }: Route.LoaderArgs) {
 * 	let ip = getClientIP(context);
 * 	return { ip: ip?.toString() ?? null };
 * }
 * ```
 *
 * The address comes from `getClientIPAddress`.
 *
 * @author [Sergio Xalambrí](https://sergiodxa.com)
 * @module Middleware/Client IP
 */
import type { IP } from "@sdxc/ip";
import type { MiddlewareFunction, RouterContextProvider } from "react-router";
import { createContext } from "react-router";
import { getClientIPAddress } from "../get-client-ip-address.js";

/**
 * Create a middleware that resolves the client's address once per request and
 * stores it in the router context.
 *
 * @returns A tuple with the middleware function and a function to read the
 * `IP`, or `null`, from the context.
 * @example
 * import { createClientIPMiddleware } from "remix-utils/middleware/client-ip";
 *
 * const [clientIPMiddleware, getClientIP] = createClientIPMiddleware();
 *
 * export const middleware: Route.MiddlewareFunction[] = [clientIPMiddleware];
 *
 * export async function loader({ context }: Route.LoaderArgs) {
 *  let ip = getClientIP(context);
 *  return { ip: ip?.toString() ?? null };
 * }
 */
export function createClientIPMiddleware(): createClientIPMiddleware.ReturnType {
	const clientIPContext = createContext<IP | null>();

	return [
		function clientIPMiddleware({ request, context }, next) {
			context.set(clientIPContext, getClientIPAddress(request));
			return next();
		},

		function getClientIP(context) {
			return context.get(clientIPContext);
		},
	];
}

export namespace createClientIPMiddleware {
	/** Reads a value this middleware stored in the router context. */
	export type MiddlewareGetter<T> = (context: Readonly<RouterContextProvider>) => T;

	/**
	 * The return type of `createClientIPMiddleware`.
	 */
	export type ReturnType = [MiddlewareFunction<Response>, MiddlewareGetter<IP | null>];
}

export const [clientIPMiddleware, getClientIP] = createClientIPMiddleware();
