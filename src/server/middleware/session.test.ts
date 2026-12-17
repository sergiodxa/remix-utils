import { describe, expect, test } from "bun:test";
import {
	createCookie,
	createMemorySessionStorage,
	isSession,
	RouterContextProvider,
	redirect,
	redirectDocument,
	type SessionStorage,
} from "react-router";
import { createSessionMiddleware } from "./session.js";
import { runMiddleware } from "./test-helper.js";

describe(createSessionMiddleware, () => {
	let cookie = createCookie("session", { secrets: ["test"] });
	let sessionStorage = createMemorySessionStorage({ cookie });

	test("the middleware sets the Session instance in the context and can be retrieved", async () => {
		let [middleware, getSession] = createSessionMiddleware(sessionStorage);

		let context = new RouterContextProvider();

		await runMiddleware(middleware, { context });

		let session = getSession(context);

		expect(session).toBeObject();
		expect(isSession(session)).toBeTrue();
	});

	test("the middleware commits the session if the data has changed", async () => {
		let [middleware, getSession] = createSessionMiddleware(sessionStorage);

		let context = new RouterContextProvider();

		let response = await runMiddleware(middleware, {
			context,
			async next() {
				let session = getSession(context);
				session.set("key", "value");
				return new Response(null);
			},
		});

		expect(response.headers.get("Set-Cookie")).toBeString();
	});

	test("the middleware doesn't commits the session if the shouldCommit function returns false", async () => {
		let [middleware, getSession] = createSessionMiddleware(sessionStorage, () => false);

		let context = new RouterContextProvider();

		let response = await runMiddleware(middleware, {
			context,
			async next() {
				let session = getSession(context);
				session.set("key", "value");
				return new Response(null);
			},
		});

		expect(response.headers.get("Set-Cookie")).toBeNull();
	});

	test("the middleware only commits the session if the shouldCommit function returns true", async () => {
		let [middleware, getSession] = createSessionMiddleware(
			sessionStorage,
			(prev, next) => prev.key !== next.key,
		);

		let context = new RouterContextProvider();

		let response = await runMiddleware(middleware, {
			context,
			async next() {
				let session = getSession(context);
				session.set("key", "value");
				return new Response(null);
			},
		});

		expect(response.headers.get("Set-Cookie")).toBeString();

		response = await runMiddleware(middleware, { context });

		expect(response.headers.get("Set-Cookie")).toBeNull();
	});

	test("a returned redirect has the session set", async () => {
		let [middleware, getSession] = createSessionMiddleware(sessionStorage);

		let context = new RouterContextProvider();

		let response = await runMiddleware(middleware, {
			context,
			async next() {
				let session = getSession(context);
				session.set("key", "value");
				return redirect("/test");
			},
		});

		let session = await sessionStorage.getSession(response.headers.get("set-cookie"));

		expect(session.get("key")).toEqual("value");
	});

	test("a returned redirectDocument has the session set", async () => {
		let [middleware, getSession] = createSessionMiddleware(sessionStorage);

		let context = new RouterContextProvider();

		let response = await runMiddleware(middleware, {
			context,
			async next() {
				let session = getSession(context);
				session.set("key", "value");
				return redirectDocument("/test");
			},
		});

		let session = await sessionStorage.getSession(response.headers.get("set-cookie"));

		expect(session.get("key")).toEqual("value");
	});

	test.failing("a thrown redirect has the session set", async () => {
		let [middleware, getSession] = createSessionMiddleware(sessionStorage);

		let context = new RouterContextProvider();

		let response = await runMiddleware(middleware, {
			context,
			next() {
				let session = getSession(context);
				session.set("key", "value");
				throw redirect("/test");
			},
		});

		let session = await sessionStorage.getSession(response.headers.get("set-cookie"));

		expect(session.get("key")).toEqual("value");
	});

	test.failing("a thrown redirectDocument has the session set", async () => {
		let [middleware, getSession] = createSessionMiddleware(sessionStorage);

		let context = new RouterContextProvider();

		let response = await runMiddleware(middleware, {
			context,
			next() {
				let session = getSession(context);
				session.set("key", "value");
				throw redirectDocument("/test");
			},
		});

		let session = await sessionStorage.getSession(response.headers.get("set-cookie"));

		expect(session.get("key")).toEqual("value");
	});

	test("a normal commit calls commitSession and does not destroy the session", async () => {
		let { storage, sessionStorage, committed, destroyed } = createTrackedSession();
		let [middleware, getSession] = createSessionMiddleware(storage);
		let context = new RouterContextProvider();

		let response = await runMiddleware(middleware, {
			context,
			async next() {
				getSession(context).set("key", "value");
				return new Response(null);
			},
		});

		expect(committed.length).toBe(1);
		expect(committed[0]?.data.key).toBe("value");
		expect(destroyed.length).toBe(0);
		expect(response.headers.getSetCookie().length).toBe(1);

		let session = await sessionStorage.getSession(response.headers.get("Set-Cookie"));
		expect(session.get("key")).toEqual("value");
	});

	test("destroying a session calls destroySession and does not commit", async () => {
		let { storage, sessionStorage, committed, destroyed, cookie } = createTrackedSession();
		let [middleware, getSession] = createSessionMiddleware(storage);
		let seeded = await commitInitialSession(sessionStorage, { userId: "1", theme: "dark" });
		let context = new RouterContextProvider();

		let response = await runMiddleware(middleware, {
			context,
			request: requestWithCookie(seeded.cookie),
			async next() {
				let session = getSession(context);
				expect(session.get("userId")).toEqual("1");
				session.unset("theme");
				session.destroy();
				return new Response(null);
			},
		});

		expect(destroyed.map((session) => session.id)).toEqual([seeded.id]);
		expect(committed.length).toBe(0);
		expect(response.headers.getSetCookie().length).toBe(1);

		let cleared = await sessionStorage.getSession(response.headers.get("Set-Cookie"));
		expect(cleared.get("userId")).toBeUndefined();
		expect(cleared.id).not.toBe(seeded.id);

		let oldSession = await sessionStorage.getSession(await cookie.serialize(seeded.id));
		expect(oldSession.get("userId")).toBeUndefined();
		expect(oldSession.get("theme")).toBeUndefined();
	});

	test("destroying a session still destroys it when shouldCommit returns false", async () => {
		let { storage, sessionStorage, committed, destroyed } = createTrackedSession();
		let [middleware, getSession] = createSessionMiddleware(storage, () => false);
		let seeded = await commitInitialSession(sessionStorage, { userId: "1" });
		let context = new RouterContextProvider();

		let response = await runMiddleware(middleware, {
			context,
			request: requestWithCookie(seeded.cookie),
			async next() {
				getSession(context).destroy();
				return new Response(null);
			},
		});

		expect(destroyed.map((session) => session.id)).toEqual([seeded.id]);
		expect(committed.length).toBe(0);
		expect(response.headers.get("Set-Cookie")).toBeString();
	});

	test("renewing a session destroys the previous id and commits the new data", async () => {
		let { storage, sessionStorage, committed, destroyed, cookie } = createTrackedSession();
		let [middleware, getSession] = createSessionMiddleware(storage);
		let seeded = await commitInitialSession(sessionStorage, { theme: "dark" });
		let context = new RouterContextProvider();

		let response = await runMiddleware(middleware, {
			context,
			request: requestWithCookie(seeded.cookie),
			async next() {
				let session = getSession(context);
				session.set("userId", "1");
				session.flash("message", "welcome");
				session.renew();
				session.set("role", "admin");

				expect(getSession(context)).toBe(session);
				expect(session.id).not.toBe(seeded.id);
				expect(session.get("theme")).toEqual("dark");
				expect(session.get("userId")).toEqual("1");
				expect(session.get("role")).toEqual("admin");
				return new Response(null);
			},
		});

		expect(destroyed.map((session) => session.id)).toEqual([seeded.id]);
		expect(committed.length).toBe(1);
		expect(committed[0]?.id).not.toBe(seeded.id);
		expect(committed[0]?.data).toMatchObject({ theme: "dark", userId: "1", role: "admin" });
		expect(response.headers.getSetCookie().length).toBe(1);

		let renewed = await sessionStorage.getSession(response.headers.get("Set-Cookie"));
		expect(renewed.id).not.toBe(seeded.id);
		expect(renewed.id).not.toBe("");
		expect(renewed.get("theme")).toEqual("dark");
		expect(renewed.get("userId")).toEqual("1");
		expect(renewed.get("role")).toEqual("admin");
		expect(renewed.get("message")).toEqual("welcome");
		expect(renewed.get("message")).toBeUndefined();

		let oldSession = await sessionStorage.getSession(await cookie.serialize(seeded.id));
		expect(oldSession.get("theme")).toBeUndefined();
	});

	test("renewing a session with no stored id commits the new session without destroying", async () => {
		let { storage, sessionStorage, committed, destroyed } = createTrackedSession();
		let [middleware, getSession] = createSessionMiddleware(storage);
		let context = new RouterContextProvider();

		let response = await runMiddleware(middleware, {
			context,
			async next() {
				let session = getSession(context);
				session.set("userId", "1");
				session.renew();
				return new Response(null);
			},
		});

		expect(destroyed.length).toBe(0);
		expect(committed.length).toBe(1);
		expect(committed[0]?.data.userId).toBe("1");

		let renewed = await sessionStorage.getSession(response.headers.get("Set-Cookie"));
		expect(renewed.id).not.toBe("");
		expect(renewed.get("userId")).toEqual("1");
	});

	test("renewing a session still commits it when shouldCommit returns false", async () => {
		let { storage, sessionStorage, committed, destroyed } = createTrackedSession();
		let [middleware, getSession] = createSessionMiddleware(storage, () => false);
		let seeded = await commitInitialSession(sessionStorage, { theme: "dark" });
		let context = new RouterContextProvider();

		let response = await runMiddleware(middleware, {
			context,
			request: requestWithCookie(seeded.cookie),
			async next() {
				let session = getSession(context);
				session.renew();
				session.set("userId", "1");
				return new Response(null);
			},
		});

		expect(destroyed.map((session) => session.id)).toEqual([seeded.id]);
		expect(committed.length).toBe(1);
		expect(committed[0]?.data).toMatchObject({ theme: "dark", userId: "1" });

		let renewed = await sessionStorage.getSession(response.headers.get("Set-Cookie"));
		expect(renewed.id).not.toBe(seeded.id);
		expect(renewed.get("userId")).toEqual("1");
		expect(renewed.get("theme")).toEqual("dark");
	});

	test("renew after destroy throws and the original session is still destroyed", async () => {
		let { storage, sessionStorage, committed, destroyed } = createTrackedSession();
		let [middleware, getSession] = createSessionMiddleware(storage);
		let seeded = await commitInitialSession(sessionStorage, { userId: "1" });
		let context = new RouterContextProvider();

		let response = await runMiddleware(middleware, {
			context,
			request: requestWithCookie(seeded.cookie),
			async next() {
				let session = getSession(context);
				session.destroy();
				expect(() => session.renew()).toThrow(
					"Cannot renew a session after it has been destroyed.",
				);
				return new Response(null);
			},
		});

		expect(destroyed.map((session) => session.id)).toEqual([seeded.id]);
		expect(committed.length).toBe(0);
		expect(response.headers.get("Set-Cookie")).toBeString();
	});

	test("destroy after renew destroys the original session and does not commit the replacement", async () => {
		let { storage, sessionStorage, committed, destroyed, cookie } = createTrackedSession();
		let [middleware, getSession] = createSessionMiddleware(storage);
		let seeded = await commitInitialSession(sessionStorage, { userId: "1", theme: "dark" });
		let context = new RouterContextProvider();

		await runMiddleware(middleware, {
			context,
			request: requestWithCookie(seeded.cookie),
			async next() {
				let session = getSession(context);
				session.set("role", "admin");
				session.renew();
				session.destroy();
				return new Response(null);
			},
		});

		expect(destroyed.map((session) => session.id)).toEqual([seeded.id]);
		expect(committed.length).toBe(0);

		let oldSession = await sessionStorage.getSession(await cookie.serialize(seeded.id));
		expect(oldSession.get("userId")).toBeUndefined();
		expect(oldSession.get("role")).toBeUndefined();
	});
});

function createTrackedSession() {
	let cookie = createCookie("session", { secrets: ["test"] });
	let sessionStorage = createMemorySessionStorage({ cookie });
	let committed: { id: string; data: Record<string, unknown> }[] = [];
	let destroyed: { id: string; data: Record<string, unknown> }[] = [];

	let storage: SessionStorage = {
		getSession(cookie, options) {
			return sessionStorage.getSession(cookie, options);
		},
		async commitSession(session, options) {
			committed.push({ id: session.id, data: { ...session.data } });
			return sessionStorage.commitSession(session, options);
		},
		async destroySession(session, options) {
			destroyed.push({ id: session.id, data: { ...session.data } });
			return sessionStorage.destroySession(session, options);
		},
	};

	return { storage, sessionStorage, committed, destroyed, cookie };
}

async function commitInitialSession(
	sessionStorage: SessionStorage,
	values: Record<string, string>,
) {
	let session = await sessionStorage.getSession();
	for (let [key, value] of Object.entries(values)) session.set(key, value);
	let setCookie = await sessionStorage.commitSession(session);
	let stored = await sessionStorage.getSession(setCookie);
	return { cookie: setCookie, id: stored.id };
}

function requestWithCookie(setCookie: string) {
	let pair = setCookie.split(";")[0] ?? setCookie;
	return new Request("https://remix.utils", { headers: { cookie: pair } });
}
