/**
 * > [!NOTE]
 * > Install using `bunx shadcn@latest add @remix-utils/middleware-session`.
 *
 * The session middleware let's you save a session object in the Router context so you can access it in any loader and ensure you're always working with the same Session instance.
 *
 * > [!WARNING]
 * > **v11.** `createSessionMiddleware(sessionStorage, shouldCommit)` keeps the same arguments. `getSession()` still returns one session object for the whole request, and that object still implements React Router's `Session`, so `get`, `set`, `flash`, `unset`, `has`, `id`, `data`, and `isSession()` work as before.
 * >
 * > The object is now a managed session. It is not the internal session created by `SessionStorage.getSession`, so referential equality with that internal object no longer holds. Call `session.destroy()` to end the session, or `session.renew()` after a privilege change to issue a new session id. The middleware performs that choice when the request ends instead of always committing the original session. That always-commit behavior is what blocked logout and session-id rotation.
 * >
 * > `destroy()` and `renew()` run even when `shouldCommit` returns `false`. `shouldCommit` only applies to an ordinary commit.
 *
 * ```ts
 * import { createSessionMiddleware } from "remix-utils/middleware/session";
 * ```
 *
 * To use it, you need to create a session storage object and pass it to the middleware.
 *
 * ```ts
 * import { createCookieSessionStorage } from "react-router";
 *
 * let sessionStorage = createCookieSessionStorage({
 * 	cookie: createCookie("session", { path: "/", sameSite: "lax" }),
 * });
 *
 * let [sessionMiddleware, getSession] = createSessionMiddleware(sessionStorage);
 * ```
 *
 * Then you can use the `sessionMiddleware` in your `app/root.tsx` function.
 *
 * ```ts
 * import { sessionMiddleware } from "~/middleware/session.server";
 *
 * export const middleware: Route.MiddlewareFunction[] = [sessionMiddleware];
 * ```
 *
 * And you can use the `getSession` function in your loaders to get the session object.
 *
 * ```ts
 * import { getSession } from "~/middleware/session.server";
 *
 * export async function loader({ context }: Route.LoaderArgs) {
 * 	let session = await getSession(context);
 * 	let user = await getUser();
 * 	session.set("user", user);
 * 	return json({ user });
 * }
 * ```
 *
 * By default the middleware will automaticaly commit the session at the end of the request, but you can customize this behavior by passing a second argument to the `createSessionMiddleware` function.
 *
 * ```ts
 * let [sessionMiddleware, getSession] = createSessionMiddleware(sessionStorage, shouldCommit);
 * ```
 *
 * The `shouldCommit` function will be called at the end of the request with the previous session data and the session data before the request, if it returns `true` the session will be committed, if it returns `false` the session will be discarded.
 *
 * If you want to commit the session only if the session data changed you can use a library like `dequal` to compare the session data.
 *
 * ```ts
 * import { dequal } from "dequal";
 *
 * let [sessionMiddleware, getSession] = createSessionMiddleware(
 * 	sessionStorage,
 * 	(previous, next) => !dequal(previous, next), // Only commit if session changed
 * );
 * ```
 *
 * Or you can use a custom function to compare the session data, maybe only if some specific fields changed.
 *
 * ```ts
 * let [sessionMiddleware, getSession] = createSessionMiddleware(sessionStorage, (previous, next) => {
 * 	return current.user.id !== previous.user.id;
 * });
 * ```
 *
 * ##### Destroying a session
 *
 * Call `session.destroy()` to end the session, for example on logout. When the request finishes, the middleware calls `sessionStorage.destroySession(session)` and appends the returned `Set-Cookie` header. It does not call `commitSession`, so the session you just deleted is not written back.
 *
 * ```ts
 * import { redirect } from "react-router";
 * import { getSession } from "~/middleware/session.server";
 *
 * export async function action({ context }: Route.ActionArgs) {
 * 	getSession(context).destroy();
 * 	return redirect("/login");
 * }
 * ```
 *
 * `destroy()` after `renew()` drops the replacement session and destroys the session id the request started with.
 *
 * ##### Renewing the session id
 *
 * Call `session.renew()` after a privilege change, such as a successful login, to prevent [session fixation](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html#renew-the-session-id-after-any-privilege-level-change). The managed session keeps its data, including flash data and anything you set before or after `renew()`. When the request finishes, the middleware destroys the previous session id and commits a new session.
 *
 * ```ts
 * import { redirect } from "react-router";
 * import { getSession } from "~/middleware/session.server";
 *
 * export async function action({ context }: Route.ActionArgs) {
 * 	let session = getSession(context);
 * 	session.set("userId", user.id);
 * 	session.renew();
 * 	return redirect("/dashboard");
 * }
 * ```
 *
 * On id-backed session storage (memory, Redis, a database), the previous id is deleted and the new cookie carries a new id. On cookie session storage the id is the cookie itself, so the committed cookie replaces the previous one. Put the new privilege in the session before `renew()` so that cookie value changes.
 *
 * The `Set-Cookie` from `destroySession` is not sent on renew, because that header expires the cookie. Only the committed session's cookie is sent.
 *
 * Calling `renew()` after `destroy()` throws.
 *
 * @author [Sergio Xalambrí](https://sergiodxa.com)
 * @module Middleware/Session
 */
import type {
	MiddlewareFunction,
	RouterContextProvider,
	Session,
	SessionData,
	SessionStorage,
} from "react-router";

import { createContext, createSession } from "react-router";

/**
 * Creates a session middleware that uses the provided session storage object
 * to manage session data.
 *
 * The session middleware will read the session data from the request cookies,
 * and store a managed session in the context for the rest of the middleware
 * or loaders and actions to use.
 *
 * After the middleware chain is done, the middleware will:
 *
 * - Call `sessionStorage.destroySession` and append its `Set-Cookie` header
 *   when `destroy()` was called. `commitSession` is not called.
 * - Destroy the previous session id (when one was already stored) and commit
 *   the replacement session when `renew()` was called.
 * - Otherwise call `shouldCommit` with the session data from the start of the
 *   request and the session data now. When it returns `true` (the default),
 *   the session is committed and a `Set-Cookie` header is added to the response.
 *
 * `destroy()` and `renew()` run even when `shouldCommit` returns `false`.
 *
 * > [!WARNING]
 * > **v11.** The `createSessionMiddleware(sessionStorage, shouldCommit)` signature is unchanged. `getSession()` returns a managed session that implements React Router's `Session` and adds `destroy()` and `renew()`. It is a different object from the one `SessionStorage.getSession` created.
 *
 * This middleware also helps implement rolling sessions by setting the session
 * cookie on every response.
 *
 * @param sessionStorage The session storage object used by the middleware
 * @param shouldCommit A function that compares the previous and next session data
 * to determine if it changed and needs to be commited. Defaults to a function that always returns true.
 * Ignored when `destroy()` or `renew()` was called.
 * @returns The session middleware and a function to get the managed session from the context
 *
 * @example
 * // app/middleware/session.ts
 * import { sessionStorage } from "~/session";
 * import { createSessionMiddleware } from "remix-utils";
 *
 * export const [sessionMiddleware, getSession] =
 *   createSessionMiddleware(sessionStorage);
 *
 * // app/root.tsx
 * import { sessionMiddleware } from "~/middleware/session";
 * export const middleware: Route.MiddlewareFunction[] = [sessionMiddleware];
 *
 * // app/routes/_index.tsx
 * import { getSession } from "~/middleware/session";
 *
 * export async function loader({ context }: Route.LoaderArgs) {
 *   let session = getSession(context);
 *   session.set("key", "value"); // This will be commited automatically
 *   return { data: session.get("data") };
 * }
 *
 * @example
 * // app/middleware/session.ts
 * import { createCookieSessionStorage } from "react-router";
 * import { createSessionMiddleware } from "remix-utils/middleware/session";
 *
 * export const [sessionMiddleware, getSession] =
 *   createSessionMiddleware((request, context) => {
 *   let url = new URL(request.url);
 *   let domain = url.hostname === "localhost" ? undefined : url.hostname;
 *   return createCookieSessionStorage({
 *     cookie: createCookie("session", { domain })
 *   })
 * });
 *
 * @example
 * // Logout destroys the session instead of committing it.
 * export async function action({ context }: Route.ActionArgs) {
 *   getSession(context).destroy();
 *   return redirect("/login");
 * }
 *
 * @example
 * // Login renews the session id to prevent session fixation.
 * export async function action({ context }: Route.ActionArgs) {
 *   let session = getSession(context);
 *   session.set("userId", user.id);
 *   session.renew();
 *   return redirect("/dashboard");
 * }
 */
export function createSessionMiddleware<Data = SessionData, FlashData = Data>(
	sessionStorage:
		| SessionStorage<Data, FlashData>
		| createSessionMiddleware.SessionStorageGetter<Data, FlashData>,
	shouldCommit: createSessionMiddleware.ShouldCommitFunction<Data> = defaultShouldCommit,
): createSessionMiddleware.ReturnType<Data, FlashData> {
	let sessionContext = createContext<createSessionMiddleware.ManagedSession<Data, FlashData>>();

	return [
		async function middleware({ request, context }, next) {
			let storage =
				typeof sessionStorage === "function" ? sessionStorage(request, context) : sessionStorage;

			let { managed, state } = createManagedSession(
				await storage.getSession(request.headers.get("Cookie")),
			);

			let initialData = structuredClone(state.current.data);

			context.set(sessionContext, managed);

			let response = await next();

			if (state.destroyed) {
				response.headers.append("Set-Cookie", await storage.destroySession(state.original));
				return response;
			}

			if (state.renewed) {
				// deleteData runs inside destroySession. Its Set-Cookie expires the
				// cookie, so it must not be sent: commitSession's cookie is the one
				// the browser should keep. A session that was never stored has no id.
				if (state.original.id !== "") {
					await storage.destroySession(state.original);
				}
				response.headers.append("Set-Cookie", await storage.commitSession(state.current));
				return response;
			}

			if (shouldCommit(initialData, structuredClone(state.current.data))) {
				response.headers.append("Set-Cookie", await storage.commitSession(state.current));
			}

			return response;
		},

		function getSession(context) {
			return context.get(sessionContext);
		},
	];
}

export namespace createSessionMiddleware {
	/**
	 * A function that returns a session storage object for the given request and
	 * context.
	 * @param request The request object
	 * @param context The router context
	 * @returns A session storage object
	 */
	export type SessionStorageGetter<Data, FlashData> = (
		request: Request,
		context: Readonly<RouterContextProvider>,
	) => SessionStorage<Data, FlashData>;

	/**
	 * A function that compares the previous and next session data to determine
	 * if it changed and needs to be committed.
	 * @param prev The previous session data
	 * @param next The next session data
	 * @returns A boolean indicating if the session should be committed
	 */
	export type ShouldCommitFunction<Data> = (prev: Partial<Data>, next: Partial<Data>) => boolean;

	/**
	 * The session stored in the router context for one request.
	 *
	 * It implements React Router's `Session` and forwards every read and write
	 * to the active session. `destroy()` and `renew()` tell the middleware how
	 * to finish the request.
	 *
	 * **v11.** This is the value `getSession()` returns. It is a different
	 * object from the session `SessionStorage.getSession` created.
	 */
	export interface ManagedSession<Data = SessionData, FlashData = Data> extends Session<
		Data,
		FlashData
	> {
		/**
		 * Destroy this session when the request ends.
		 *
		 * The middleware calls `sessionStorage.destroySession` and appends that
		 * `Set-Cookie` header. It does not call `commitSession`.
		 *
		 * This runs even when `shouldCommit` returns `false`.
		 *
		 * Calling `destroy()` after `renew()` drops the renewed session and
		 * destroys the session id this request started with.
		 */
		destroy(): void;

		/**
		 * Issue a new session id when the request ends, keeping the current data.
		 *
		 * Use this after a privilege change (login, impersonation, role change)
		 * so a session id from before the change cannot be reused.
		 *
		 * Reads and writes on this same object stay attached to the replacement
		 * session, including flash data. The middleware deletes the previous id,
		 * when one was already stored, and commits the replacement. It does not
		 * send the `Set-Cookie` header from `destroySession`, because that header
		 * expires the cookie.
		 *
		 * This runs even when `shouldCommit` returns `false`.
		 *
		 * @throws If `destroy()` was already called for this request.
		 */
		renew(): void;
	}

	/** Reads a value this middleware stored in the router context. */
	export type MiddlewareGetter<T> = (context: Readonly<RouterContextProvider>) => T;

	export type ReturnType<Data, FlashData> = [
		MiddlewareFunction<Response>,
		MiddlewareGetter<ManagedSession<Data, FlashData>>,
	];
}

interface SessionRequestState<Data, FlashData> {
	current: Session<Data, FlashData>;
	original: Session<Data, FlashData>;
	destroyed: boolean;
	renewed: boolean;
}

function createManagedSession<Data, FlashData>(
	session: Session<Data, FlashData>,
): {
	managed: createSessionMiddleware.ManagedSession<Data, FlashData>;
	state: SessionRequestState<Data, FlashData>;
} {
	let state: SessionRequestState<Data, FlashData> = {
		current: session,
		original: session,
		destroyed: false,
		renewed: false,
	};

	let managed: createSessionMiddleware.ManagedSession<Data, FlashData> = {
		get id() {
			return state.current.id;
		},
		get data() {
			return state.current.data;
		},
		has(name) {
			return state.current.has(name);
		},
		get(name) {
			return state.current.get(name);
		},
		set(name, value) {
			state.current.set(name, value);
		},
		flash(name, value) {
			state.current.flash(name, value);
		},
		unset(name) {
			state.current.unset(name);
		},
		destroy() {
			state.destroyed = true;
		},
		renew() {
			if (state.destroyed) {
				throw new Error("Cannot renew a session after it has been destroyed.");
			}

			// `.data` already stores flash entries under `__flash_<name>__` keys.
			// Passing that object to `createSession` copies them into the new map.
			state.current = createSession<Data, FlashData>(structuredClone(state.current.data) as Data);
			state.renewed = true;
		},
	};

	return { managed, state };
}

function defaultShouldCommit() {
	return true;
}
