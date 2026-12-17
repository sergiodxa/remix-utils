import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, render } from "@testing-library/react";
import { Component, type ReactNode } from "react";
import { createRoutesStub, Outlet } from "react-router";
import type { StandardSchemaV1 } from "@standard-schema/spec";
import { z } from "zod";
import { useHandle } from "./use-handle.js";

let registeredBySuite = false;

beforeAll(() => {
	if (!GlobalRegistrator.isRegistered) {
		GlobalRegistrator.register();
		registeredBySuite = true;
	}
});

afterEach(() => {
	cleanup();
});

afterAll(async () => {
	if (registeredBySuite) await GlobalRegistrator.unregister();
});

describe(useHandle.name, () => {
	test("returns top-level handle values in route order", () => {
		expect(
			readHandles(
				[{ breadcrumb: "Home" }, { breadcrumb: "Posts" }, { breadcrumb: "Post" }],
				"breadcrumb",
			),
		).toBe('string:"Home"|string:"Posts"|string:"Post"');
	});

	test("resolves dot-notation keys", () => {
		expect(
			readHandles(
				[
					{ meta: { title: "Home" } },
					{ meta: { title: "Posts" } },
					{ meta: { description: "skipped" } },
					{ title: "not-nested" },
					{ meta: "title" },
				],
				"meta.title",
			),
		).toBe('string:"Home"|string:"Posts"');
	});

	test("keeps a nested null and skips a nested undefined", () => {
		expect(
			readHandles([{ meta: { title: undefined } }, { meta: { title: null } }], "meta.title"),
		).toBe("null");
	});

	test("skips matches with a missing handle", () => {
		expect(readHandles([undefined, { other: true }, { breadcrumb: "Home" }], "breadcrumb")).toBe(
			'string:"Home"',
		);
	});

	test("skips primitive handles", () => {
		expect(readHandles(["breadcrumb", 1, true, false, { breadcrumb: "Home" }], "breadcrumb")).toBe(
			'string:"Home"',
		);
	});

	test("skips null handles", () => {
		expect(readHandles([null, { breadcrumb: "Home" }], "breadcrumb")).toBe('string:"Home"');
	});

	test("skips undefined values and keeps null, false, 0, and empty string", () => {
		expect(
			readHandles(
				[
					{ breadcrumb: undefined },
					{ breadcrumb: null },
					{ breadcrumb: false },
					{ breadcrumb: 0 },
					{ breadcrumb: "" },
				],
				"breadcrumb",
			),
		).toBe('null|boolean:false|number:0|string:""');
	});

	test("skips __proto__, constructor, and prototype segments", () => {
		let handle: Record<string, unknown> = {};
		Object.defineProperty(handle, "__proto__", {
			value: { polluted: true },
			enumerable: true,
		});
		Object.defineProperty(handle, "constructor", {
			value: { polluted: true },
			enumerable: true,
		});
		Object.defineProperty(handle, "prototype", {
			value: { polluted: true },
			enumerable: true,
		});
		handle.breadcrumb = "Home";

		let nested: Record<string, unknown> = {};
		Object.defineProperty(nested, "__proto__", {
			value: { polluted: true },
			enumerable: true,
		});
		Object.defineProperty(nested, "constructor", {
			value: { polluted: true },
			enumerable: true,
		});
		Object.defineProperty(nested, "prototype", {
			value: { polluted: true },
			enumerable: true,
		});
		nested.title = "Posts";

		expect(readHandles([handle], "__proto__")).toBe("");
		expect(readHandles([handle], "constructor")).toBe("");
		expect(readHandles([handle], "prototype")).toBe("");
		expect(readHandles([handle], "breadcrumb")).toBe('string:"Home"');
		expect(readHandles([{ meta: nested }], "meta.__proto__")).toBe("");
		expect(readHandles([{ meta: nested }], "meta.constructor")).toBe("");
		expect(readHandles([{ meta: nested }], "meta.prototype")).toBe("");
		expect(readHandles([{ meta: nested }], "meta.title")).toBe('string:"Posts"');
		expect(readHandles([handle], "constructor.prototype")).toBe("");
	});

	test("skips prototype-chain properties such as toString", () => {
		let inherited = Object.create({ breadcrumb: "inherited", toString: () => "inherited" }) as {
			label?: string;
		};
		inherited.label = "own";

		expect(readHandles([{ breadcrumb: "Home" }], "toString")).toBe("");
		expect(readHandles([inherited], "breadcrumb")).toBe("");
		expect(readHandles([inherited], "toString")).toBe("");
		expect(readHandles([inherited], "label")).toBe('string:"own"');
		expect(readHandles([{ toString: "label" }], "toString")).toBe('string:"label"');
	});

	test("returns an empty array when nothing matches", () => {
		expect(readHandles([null, "nope", { title: "Home" }, undefined], "breadcrumb")).toBe("");
		expect(readHandles([], "breadcrumb")).toBe("");
	});

	test("validates each matched value with a Standard Schema", () => {
		let schema = z.string();

		expect(
			readHandles([{ breadcrumb: "Home" }, { breadcrumb: "Posts" }], "breadcrumb", schema),
		).toBe('string:"Home"|string:"Posts"');
	});

	test("returns transformed schema output", () => {
		let schema = z.string().transform((value) => value.trim().toUpperCase());

		expect(
			readHandles([{ breadcrumb: "  home  " }, { breadcrumb: "posts" }], "breadcrumb", schema),
		).toBe('string:"HOME"|string:"POSTS"');
	});

	test("throws when an item fails schema validation", () => {
		let schema = z.string();
		let message = readHandleError(
			[{ breadcrumb: "Home" }, { breadcrumb: 12 }],
			"breadcrumb",
			schema,
		);

		expect(message).toContain('useHandle validation failed for "breadcrumb"');
		expect(message).toContain("expected string, received number");
	});

	test("throws when the schema validates asynchronously", () => {
		let schema = z.string().refine(async () => true);
		let message = readHandleError([{ breadcrumb: "Home" }], "breadcrumb", schema);

		expect(message).toContain("useHandle only supports synchronous schemas");
		expect(message).toContain('"breadcrumb"');
		expect(message).toContain("Promise");
	});

	test("does not leave a rejected async schema unhandled", async () => {
		let rejections: Array<unknown> = [];
		function onRejection(reason: unknown) {
			rejections.push(reason);
		}
		process.on("unhandledRejection", onRejection);

		try {
			let schema: StandardSchemaV1 = {
				"~standard": {
					version: 1,
					vendor: "test",
					validate() {
						return Promise.reject(new Error("boom"));
					},
				},
			};

			let message = readHandleError([{ breadcrumb: "Home" }], "breadcrumb", schema);
			await new Promise((resolve) => setTimeout(resolve, 0));

			expect(message).toContain("useHandle only supports synchronous schemas");
			expect(rejections).toEqual([]);
		} finally {
			process.off("unhandledRejection", onRejection);
		}
	});

	test("treats an empty options object like a call without a schema", () => {
		expect(readHandles([{ breadcrumb: 1 }, { breadcrumb: "ok" }], "breadcrumb", "empty")).toBe(
			'number:1|string:"ok"',
		);
	});
});

function readHandles(handles: Array<unknown>, key: string, schema?: StandardSchemaV1 | "empty") {
	cleanup();

	function Probe() {
		let values =
			schema === "empty"
				? useHandle(key, {})
				: schema
					? useHandle(key, { schema })
					: useHandle(key);
		return <pre data-testid="values">{values.map(describeValue).join("|")}</pre>;
	}

	let Stub = createHandleStub(handles, Probe);
	let view = render(<Stub initialEntries={[initialEntry(handles.length)]} />);
	return view.getByTestId("values").textContent;
}

function readHandleError(handles: Array<unknown>, key: string, schema: StandardSchemaV1) {
	cleanup();
	let consoleError = console.error;
	console.error = () => undefined;

	try {
		function Reader() {
			useHandle(key, { schema });
			return <pre data-testid="values" />;
		}

		function Probe() {
			return (
				<HandleErrorBoundary>
					<Reader />
				</HandleErrorBoundary>
			);
		}

		let Stub = createHandleStub(handles, Probe);
		let view = render(<Stub initialEntries={[initialEntry(handles.length)]} />);
		return view.getByTestId("error").textContent ?? "";
	} finally {
		console.error = consoleError;
	}
}

class HandleErrorBoundary extends Component<{ children: ReactNode }, { message: string | null }> {
	state = { message: null as string | null };

	static getDerivedStateFromError(error: unknown) {
		return { message: error instanceof Error ? error.message : String(error) };
	}

	override render() {
		if (this.state.message) return <p data-testid="error">{this.state.message}</p>;
		return this.props.children;
	}
}

type TestRoute = {
	path?: string;
	index?: boolean;
	handle?: unknown;
	Component: () => ReactNode;
	children?: TestRoute[];
};

function createHandleStub(handles: Array<unknown>, Component: () => ReactNode) {
	let route: TestRoute = { index: true, Component };

	if (handles.length === 0) {
		route = { path: "/", Component };
	}

	for (let index = handles.length - 1; index >= 0; index--) {
		let parent: TestRoute = {
			path: index === 0 ? "/" : `level-${index}`,
			Component: Outlet,
			children: [route],
		};
		if (handles[index] !== undefined) parent.handle = handles[index];
		route = parent;
	}

	return createRoutesStub([route] as Parameters<typeof createRoutesStub>[0]);
}

function initialEntry(handleCount: number) {
	if (handleCount <= 1) return "/";
	let segments: Array<string> = [];
	for (let index = 1; index < handleCount; index++) segments.push(`level-${index}`);
	return `/${segments.join("/")}`;
}

function describeValue(value: unknown) {
	if (value === null) return "null";
	return `${typeof value}:${JSON.stringify(value)}`;
}
