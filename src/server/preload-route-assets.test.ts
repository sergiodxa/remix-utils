import { describe, expect, test } from "bun:test";
import type { EntryContext, LinkDescriptor } from "react-router";
import { preloadLinkedAssets, preloadRouteAssets } from "./preload-route-assets.js";

/** `LinkDescriptor` does not declare `fetchPriority` yet. Route `links()` can still set it. */
type LinkedAsset = LinkDescriptor & {
	fetchPriority?: "high" | "low" | "auto";
};

let context: EntryContext = {
	isSpaMode: false,
	manifest: {
		url: "/manifest.js",
		routes: {
			root: {
				hasAction: false,
				hasClientAction: false,
				hasClientLoader: false,
				hasErrorBoundary: false,
				hasLoader: false,
				id: "root",
				module: "/root.js",
				imports: ["/chunk-3.js", "/chunk-4.js"],
				hasClientMiddleware: false,
				clientActionModule: undefined,
				clientLoaderModule: undefined,
				clientMiddlewareModule: undefined,
				hydrateFallbackModule: undefined,
			},
			"routes/index": {
				hasAction: false,
				hasClientAction: false,
				hasClientLoader: false,
				hasErrorBoundary: false,
				hasLoader: false,
				id: "routes/index",
				imports: ["/chunk-5.js"],
				module: "/routes/index.js",
				hasClientMiddleware: false,
				clientActionModule: undefined,
				clientLoaderModule: undefined,
				clientMiddlewareModule: undefined,
				hydrateFallbackModule: undefined,
			},
		},
		version: "latest",
		entry: {
			imports: ["/chunk-1.js", "/chunk-2.js"],
			module: "/entry.client.js",
		},
	},
	routeModules: {
		root: {
			default() {
				return null;
			},
			links() {
				return [{ rel: "stylesheet", href: "/styles.css" }];
			},
		},
		"routes/index": {
			default() {
				return null;
			},
			links: undefined,
		},
	},
	future: {},
	staticHandlerContext: {
		actionData: {},
		actionHeaders: {},
		basename: "/",
		errors: {},
		loaderData: {},
		loaderHeaders: {},
		location: {
			hash: "hash",
			key: "key",
			pathname: "/",
			search: "",
			state: null,
		},
		matches: [
			{
				params: {},
				pathname: "/",
				pathnameBase: "/",
				route: {
					id: "root",
				},
			},
			{
				params: {},
				pathname: "/",
				pathnameBase: "/",
				route: {
					id: "routes/index",
				},
			},
		],
		statusCode: 200,
	},
	serializeError(error) {
		return { message: error.message, stack: error.stack };
	},
	ssr: false,
	routeDiscovery: {
		mode: "lazy",
		manifestPath: "",
	},
};

// TODO Fix this
describe(preloadRouteAssets, () => {
	test("should add the Link headers", () => {
		let headers = new Headers();

		preloadRouteAssets(context, headers);

		expect(headers.get("link")).toMatchSnapshot(
			`"</styles.css>; rel=preload; as=style, </manifest.js>; rel=preload; as=script; crossorigin=anonymous, </entry.client.js>; rel=preload; as=script; crossorigin=anonymous, </chunk-1.js>; rel=preload; as=script; crossorigin=anonymous, </chunk-2.js>; rel=preload; as=script; crossorigin=anonymous, </root.js>; rel=preload; as=script; crossorigin=anonymous, </chunk-3.js>; rel=preload; as=script; crossorigin=anonymous, </chunk-4.js>; rel=preload; as=script; crossorigin=anonymous, </routes/index.js>; rel=preload; as=script; crossorigin=anonymous, </chunk-5.js>; rel=preload; as=script; crossorigin=anonymous"`,
		);
	});

	test("should respect manually added Link headers", () => {
		let headers = new Headers();
		headers.set("Link", "</custom.js>; rel=preload; as=script");
		preloadRouteAssets(context, headers);
		expect(headers.get("link")).toMatchSnapshot(
			`"</custom.js>; rel=preload; as=script, </styles.css>; rel=preload; as=style, </manifest.js>; rel=preload; as=script; crossorigin=anonymous, </entry.client.js>; rel=preload; as=script; crossorigin=anonymous, </chunk-1.js>; rel=preload; as=script; crossorigin=anonymous, </chunk-2.js>; rel=preload; as=script; crossorigin=anonymous, </root.js>; rel=preload; as=script; crossorigin=anonymous, </chunk-3.js>; rel=preload; as=script; crossorigin=anonymous, </chunk-4.js>; rel=preload; as=script; crossorigin=anonymous, </routes/index.js>; rel=preload; as=script; crossorigin=anonymous, </chunk-5.js>; rel=preload; as=script; crossorigin=anonymous"`,
		);
	});
});

describe(preloadLinkedAssets, () => {
	function contextWithLinks(
		links: LinkedAsset[],
		options?: { css?: string[]; extraLinks?: LinkedAsset[] },
	): EntryContext {
		let root = context.manifest.routes.root;
		let index = context.manifest.routes["routes/index"];
		if (!root || !index) throw new Error("Missing route manifest entries");

		return {
			...context,
			manifest: {
				...context.manifest,
				routes: {
					...context.manifest.routes,
					root: { ...root, css: options?.css },
					"routes/index": { ...index },
				},
			},
			routeModules: {
				root: {
					default() {
						return null;
					},
					links() {
						return links;
					},
				},
				"routes/index": {
					default() {
						return null;
					},
					links: options?.extraLinks ? () => options.extraLinks ?? [] : undefined,
				},
			},
		};
	}

	function linkHeader(
		links: LinkedAsset[],
		options?: { css?: string[]; extraLinks?: LinkedAsset[] },
	) {
		let headers = new Headers();
		preloadLinkedAssets(contextWithLinks(links, options), headers);
		return headers.get("link");
	}

	let cases: { name: string; link: LinkedAsset; header: string }[] = [
		{
			name: "defaults crossorigin to anonymous for font preloads",
			link: { rel: "preload", href: "/fonts/inter.woff2", as: "font" },
			header: "</fonts/inter.woff2>; rel=preload; as=font; crossorigin=anonymous",
		},
		{
			name: "keeps an explicit anonymous crossOrigin on font preloads",
			link: {
				rel: "preload",
				href: "/fonts/inter.woff2",
				as: "font",
				crossOrigin: "anonymous",
			},
			header: "</fonts/inter.woff2>; rel=preload; as=font; crossorigin=anonymous",
		},
		{
			name: "keeps use-credentials on font preloads",
			link: {
				rel: "preload",
				href: "/fonts/inter.woff2",
				as: "font",
				crossOrigin: "use-credentials",
			},
			header: "</fonts/inter.woff2>; rel=preload; as=font; crossorigin=use-credentials",
		},
		{
			name: "includes type and the default crossorigin on font preloads",
			link: {
				rel: "preload",
				href: "/fonts/inter.woff2",
				as: "font",
				type: "font/woff2",
			},
			header:
				'</fonts/inter.woff2>; rel=preload; as=font; type="font/woff2"; crossorigin=anonymous',
		},
		{
			name: "includes type and an explicit crossOrigin on font preloads",
			link: {
				rel: "preload",
				href: "/fonts/inter.woff2",
				as: "font",
				type: "font/woff2",
				crossOrigin: "use-credentials",
			},
			header:
				'</fonts/inter.woff2>; rel=preload; as=font; type="font/woff2"; crossorigin=use-credentials',
		},
		{
			name: "quotes type values that contain quotes",
			link: {
				rel: "preload",
				href: "/fonts/inter.woff2",
				as: "font",
				type: 'font/woff2;charset="utf-8"',
			},
			header:
				'</fonts/inter.woff2>; rel=preload; as=font; type="font/woff2;charset=\\"utf-8\\""; crossorigin=anonymous',
		},
		{
			name: "omits crossorigin on non-font preloads unless the descriptor sets it",
			link: { rel: "preload", href: "/hero.avif", as: "image" },
			header: "</hero.avif>; rel=preload; as=image",
		},
		{
			name: "includes type without crossorigin on non-font preloads",
			link: { rel: "preload", href: "/hero.avif", as: "image", type: "image/avif" },
			header: '</hero.avif>; rel=preload; as=image; type="image/avif"',
		},
		{
			name: "includes an explicit crossOrigin on non-font preloads",
			link: {
				rel: "preload",
				href: "/api/data.json",
				as: "fetch",
				crossOrigin: "anonymous",
				type: "application/json",
			},
			header:
				'</api/data.json>; rel=preload; as=fetch; type="application/json"; crossorigin=anonymous',
		},
		{
			name: "preloads stylesheets and forwards type and crossOrigin",
			link: {
				rel: "stylesheet",
				href: "/app.css",
				type: "text/css",
				crossOrigin: "anonymous",
			},
			header: '</app.css>; rel=preload; as=style; type="text/css"; crossorigin=anonymous',
		},
		{
			name: "preloads stylesheets that omit type and crossOrigin",
			link: { rel: "stylesheet", href: "/app.css" },
			header: "</app.css>; rel=preload; as=style",
		},
		{
			name: "includes fetchpriority=high on preloaded links",
			link: { rel: "preload", href: "/hero.avif", as: "image", fetchPriority: "high" },
			header: "</hero.avif>; rel=preload; as=image; fetchpriority=high",
		},
		{
			name: "includes fetchpriority=low on preloaded links",
			link: {
				rel: "preload",
				href: "/fonts/inter.woff2",
				as: "font",
				type: "font/woff2",
				fetchPriority: "low",
			},
			header:
				'</fonts/inter.woff2>; rel=preload; as=font; type="font/woff2"; crossorigin=anonymous; fetchpriority=low',
		},
		{
			name: "includes fetchpriority=auto on preloaded links",
			link: { rel: "stylesheet", href: "/app.css", fetchPriority: "auto" },
			header: "</app.css>; rel=preload; as=style; fetchpriority=auto",
		},
		{
			name: "omits fetchpriority when the descriptor does not set it",
			link: { rel: "preload", href: "/hero.avif", as: "image" },
			header: "</hero.avif>; rel=preload; as=image",
		},
	];

	for (let { name, link, header } of cases) {
		test(name, () => {
			expect(linkHeader([link])).toBe(header);
		});
	}

	test("omits fetchpriority when the value is not high, low, or auto", () => {
		let link: LinkedAsset = { rel: "preload", href: "/hero.avif", as: "image" };
		Object.assign(link, { fetchPriority: "highest" });
		expect(linkHeader([link])).toBe("</hero.avif>; rel=preload; as=image");
	});

	test("ignores links that are not preloads or stylesheets", () => {
		expect(
			linkHeader([
				{ rel: "icon", href: "/favicon.ico" },
				{ rel: "preload", href: "/missing-as.js" },
				{ page: "/about" },
			]),
		).toBe(null);
	});

	test("preloads manifest stylesheets without crossorigin alongside fonts", () => {
		expect(
			linkHeader([{ rel: "preload", href: "/fonts/inter.woff2", as: "font", type: "font/woff2" }], {
				css: ["/root.css"],
			}),
		).toBe(
			'</root.css>; rel=preload; as=style, </fonts/inter.woff2>; rel=preload; as=font; type="font/woff2"; crossorigin=anonymous',
		);
	});

	test("dedupes linked assets by href and keeps the first descriptor", () => {
		expect(
			linkHeader(
				[
					{
						rel: "preload",
						href: "/fonts/inter.woff2",
						as: "font",
						crossOrigin: "use-credentials",
					},
				],
				{
					extraLinks: [{ rel: "preload", href: "/fonts/inter.woff2", as: "font" }],
				},
			),
		).toBe("</fonts/inter.woff2>; rel=preload; as=font; crossorigin=use-credentials");
	});

	test("keeps distinct font files and appends to an existing Link header", () => {
		let headers = new Headers();
		headers.append("Link", "</custom.js>; rel=preload; as=script");
		preloadLinkedAssets(
			contextWithLinks([
				{ rel: "preload", href: "/fonts/inter.woff2", as: "font", type: "font/woff2" },
				{ rel: "preload", href: "/fonts/inter.woff", as: "font", type: "font/woff" },
			]),
			headers,
		);

		expect(headers.get("link")).toBe(
			'</custom.js>; rel=preload; as=script, </fonts/inter.woff2>; rel=preload; as=font; type="font/woff2"; crossorigin=anonymous, </fonts/inter.woff>; rel=preload; as=font; type="font/woff"; crossorigin=anonymous',
		);
	});

	test("includes font crossorigin when preloading every route asset", () => {
		let headers = new Headers();
		preloadRouteAssets(
			contextWithLinks([
				{ rel: "stylesheet", href: "/styles.css" },
				{ rel: "preload", href: "/fonts/inter.woff2", as: "font" },
			]),
			headers,
		);

		expect(headers.get("link")).toBe(
			"</styles.css>; rel=preload; as=style, </fonts/inter.woff2>; rel=preload; as=font; crossorigin=anonymous, </manifest.js>; rel=preload; as=script; crossorigin=anonymous, </entry.client.js>; rel=preload; as=script; crossorigin=anonymous, </chunk-1.js>; rel=preload; as=script; crossorigin=anonymous, </chunk-2.js>; rel=preload; as=script; crossorigin=anonymous, </root.js>; rel=preload; as=script; crossorigin=anonymous, </chunk-3.js>; rel=preload; as=script; crossorigin=anonymous, </chunk-4.js>; rel=preload; as=script; crossorigin=anonymous, </routes/index.js>; rel=preload; as=script; crossorigin=anonymous, </chunk-5.js>; rel=preload; as=script; crossorigin=anonymous",
		);
	});
});
