/**
 * > [!NOTE]
 * > Install using `bunx shadcn@latest add @remix-utils/use-handle`.
 *
 * > [!NOTE]
 * > This depends on `react`, and `react-router`. Passing `schema` also depends on `@standard-schema/spec`.
 *
 * `useHandle` reads one key from every active route `handle` and returns the values in route order.
 *
 * The key can be a top-level name such as `"breadcrumb"` or a dot-notation path such as `"meta.title"`. The hook always returns an array. Use `.at(0)` for the first match and `.at(-1)` for the last one.
 *
 * ```ts
 * import { useHandle } from "remix-utils/use-handle";
 *
 * export function PageTitle() {
 * 	let breadcrumbs = useHandle("breadcrumb");
 * 	let first = breadcrumbs.at(0);
 * 	let title = useHandle("meta.title").at(-1);
 *
 * 	return (
 * 		<header>
 * 			<p>{String(first ?? "")}</p>
 * 			<h1>{String(title ?? "")}</h1>
 * 		</header>
 * 	);
 * }
 * ```
 *
 * Routes that do not export a handle, or whose handle is `null` or not an object, are skipped. Missing keys and `undefined` values are skipped. Other falsy values (`false`, `0`, `""`, and `null`) are kept.
 *
 * ```ts
 * export let handle = { breadcrumb: "Posts", meta: { title: "Posts" } };
 * ```
 *
 * Pass `{ schema }` to validate each matched value with a synchronous [Standard Schema](https://standardschema.dev/). The schema describes one item, not the array. `useHandle` returns the schema output, so transformations are preserved.
 *
 * ```ts
 * import { useHandle } from "remix-utils/use-handle";
 * import { z } from "zod";
 *
 * let breadcrumb = z.object({
 * 	label: z.string(),
 * 	to: z.string(),
 * });
 *
 * export function Breadcrumbs() {
 * 	let crumbs = useHandle("breadcrumb", { schema: breadcrumb });
 * 	let first = crumbs.at(0);
 * 	let last = crumbs.at(-1);
 * }
 * ```
 *
 * An invalid item throws. Async schemas throw because `useHandle` only supports synchronous schemas.
 *
 * @author [Sergio Xalambrí](https://sergiodxa.com)
 * @module Hook/Use Handle
 */
import type { StandardSchemaV1 } from "@standard-schema/spec";
import { useMatches } from "react-router";

/**
 * Read one key from every active route handle and return the values in route order.
 *
 * @param key Top-level key (`"breadcrumb"`) or dot-notation path (`"meta.title"`).
 * @param options Optional settings. `schema` validates each matched value individually.
 * @returns Every defined value, from the root match to the leaf. Use `.at(0)` or `.at(-1)` for the first or last match.
 * @example
 * let breadcrumbs = useHandle("breadcrumb");
 * let title = useHandle("meta.title").at(-1);
 * @example
 * let crumbs = useHandle("breadcrumb", { schema: breadcrumbSchema });
 * let first = crumbs.at(0);
 * let last = crumbs.at(-1);
 */
export function useHandle(key: string): Array<unknown>;
export function useHandle<Schema extends StandardSchemaV1>(
	key: string,
	options: { schema: Schema },
): Array<StandardSchemaV1.InferOutput<Schema>>;
export function useHandle(key: string, options?: { schema?: undefined }): Array<unknown>;
export function useHandle(key: string, options?: { schema?: StandardSchemaV1 }): Array<unknown> {
	let values: Array<unknown> = [];

	for (let match of useMatches()) {
		if (!isRecord(match.handle)) continue;

		let value = readHandleValue(match.handle, key);
		if (value === undefined) continue;

		values.push(options?.schema ? validateHandleValue(key, value, options.schema) : value);
	}

	return values;
}

function readHandleValue(handle: Record<string, unknown>, key: string): unknown {
	let current: unknown = handle;

	for (let segment of key.split(".")) {
		if (isBlockedSegment(segment)) return undefined;
		if (!isRecord(current)) return undefined;
		if (!Object.hasOwn(current, segment)) return undefined;
		current = current[segment];
	}

	return current;
}

function validateHandleValue(key: string, value: unknown, schema: StandardSchemaV1): unknown {
	let result = schema["~standard"].validate(value);
	if (isPromise(result)) {
		// The caller cannot await this hook, so drop the async result instead of leaving a rejection unhandled.
		void result.then(
			() => undefined,
			() => undefined,
		);
		throw new Error(
			`useHandle only supports synchronous schemas. The schema for "${key}" returned a Promise.`,
		);
	}

	if ("issues" in result && result.issues) {
		throw new Error(`useHandle validation failed for "${key}": ${formatIssues(result.issues)}`);
	}

	return result.value;
}

function formatIssues(issues: ReadonlyArray<StandardSchemaV1.Issue>): string {
	return issues
		.map((issue) => {
			let path = issue.path
				?.map((segment) => {
					if (typeof segment === "object" && segment !== null && "key" in segment) {
						return String(segment.key);
					}
					return String(segment);
				})
				.filter((segment) => segment.length > 0);

			if (!path || path.length === 0) return issue.message;
			return `${path.join(".")}: ${issue.message}`;
		})
		.join("; ");
}

function isBlockedSegment(segment: string): boolean {
	return segment === "__proto__" || segment === "constructor" || segment === "prototype";
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function isPromise(value: unknown): value is Promise<unknown> {
	return (
		typeof value === "object" &&
		value !== null &&
		"then" in value &&
		typeof value.then === "function"
	);
}
