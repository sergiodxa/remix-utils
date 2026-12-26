# Remix Utils

This package contains simple utility functions to use with [React Router](https://reactrouter.com/).

## Installation

```bash
npm install remix-utils
```

### Shadcn Registry

Add this to your `components.json`:

```json
{
	"registries": {
		"@remix-utils": "https://sergiodxa.github.io/remix-utils/r/{name}.json"
	}
}
```

Then install any utility with `bunx shadcn@latest add @remix-utils/<item>`.

Additional optional dependencies may be needed, all optional dependencies are:

- `react-router`
- `@edgefirst-dev/batcher`
- `@sdxc/crypto@2026.12.15`
- `@sdxc/jwt@2026.12.15`
- `@sdxc/result@2026.10.13`
- `@sdxc/server-timing@2026.10.13`
- `@sdxc/ip@2026.12.15`
- `intl-parse-accept-language`
- `react`

> [!NOTE]
> Install optional dependencies only when needed. Use `npm add <dependency>`, for example `npm add react-router`.

The utils that require an extra optional dependency mention it in their documentation.

If you want to install them all run:

```sh
npm add @edgefirst-dev/batcher @sdxc/crypto@2026.12.15 @sdxc/jwt@2026.12.15 @sdxc/result@2026.10.13 @sdxc/server-timing@2026.10.13 @sdxc/ip@2026.12.15 intl-parse-accept-language
```

React and React Router packages should be already installed in your project.

> [!IMPORTANT]
> Remix Utils requires **React Router v8**, which itself requires **React ≥19.2.7** and **Node ≥22.22.0**. If your app is still on React Router v7, stay on Remix Utils 9.x.

## Upgrade from Remix Utils v6

Check the [v6 to v7 upgrade guide](./docs/v6-to-v7.md).

## API Reference

### promiseHash

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/promise`.

The `promiseHash` function is not directly related to Remix but it's a useful function when working with loaders and actions.

This function is an object version of `Promise.all` which lets you pass an object with promises and get an object with the same keys with the resolved values.

```ts
import { promiseHash } from "remix-utils/promise";

export async function loader({ request }: Route.LoaderArgs) {
	return json(
		await promiseHash({
			user: getUser(request),
			posts: getPosts(request),
		}),
	);
}
```

You can use nested `promiseHash` to get a nested object with resolved values.

```ts
import { promiseHash } from "remix-utils/promise";

export async function loader({ request }: Route.LoaderArgs) {
	return json(
		await promiseHash({
			user: getUser(request),
			posts: promiseHash({
				list: getPosts(request),
				comments: promiseHash({
					list: getComments(request),
					likes: getLikes(request),
				}),
			}),
		}),
	);
}
```

### timeout

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/promise`.

The `timeout` function lets you attach a timeout to any promise, if the promise doesn't resolve or reject before the timeout, it will reject with a `TimeoutError`.

```ts
import { timeout } from "remix-utils/promise";

try {
	let result = await timeout(fetch("https://example.com"), { ms: 100 });
} catch (error) {
	if (error instanceof TimeoutError) {
		// Handle timeout
	}
}
```

Here the fetch needs to happen in less than 100ms, otherwise it will throw a `TimeoutError`.

If the promise is cancellable with an AbortSignal you can pass the AbortController to the `timeout` function.

```ts
import { timeout } from "remix-utils/promise";

try {
	let controller = new AbortController();
	let result = await timeout(fetch("https://example.com", { signal: controller.signal }), {
		ms: 100,
		controller,
	});
} catch (error) {
	if (error instanceof TimeoutError) {
		// Handle timeout
	}
}
```

Here after 100ms, `timeout` will call `controller.abort()` which will mark the `controller.signal` as aborted.

### cacheAssets

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/cache-assets`.

> [!NOTE]
> This can only be run inside `entry.client`.

This function lets you easily cache inside the [browser's Cache Storage](https://developer.mozilla.org/en-US/docs/Web/API/CacheStorage) every JS file built by Remix.

To use it, open your `entry.client` file and add this:

```ts
import { cacheAssets } from "remix-utils/cache-assets";

cacheAssets().catch((error) => {
	// do something with the error, or not
});
```

The function receives an optional options object with two options:

- `cacheName` is the name of the [Cache object](https://developer.mozilla.org/en-US/docs/Web/API/Cache) to use, the default value is `assets`.
- `buildPath` is the pathname prefix for all Remix built assets, the default value is `/build/` which is the default build path of Remix itself.

It's important that if you changed your build path in `remix.config.js` you pass the same value to `cacheAssets` or it will not find your JS files.

The `cacheName` can be left as is unless you're adding a Service Worker to your app and want to share the cache.

```ts
import { cacheAssets } from "remix-utils/cache-assets";

cacheAssests({ cacheName: "assets", buildPath: "/build/" }).catch((error) => {
	// do something with the error, or not
});
```

### ClientOnly

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/client-only`.

> [!NOTE]
> This depends on `react`.

The ClientOnly component lets you render the children element only on the client-side, avoiding rendering it the server-side.

You can provide a fallback component to be used on SSR, and while optional, it's highly recommended to provide one to avoid content layout shift issues.

```tsx
import { ClientOnly } from "remix-utils/client-only";

export default function Component() {
	return (
		<ClientOnly fallback={<SimplerStaticVersion />}>
			{() => <ComplexComponentNeedingBrowserEnvironment />}
		</ClientOnly>
	);
}
```

This component is handy when you have some complex component that needs a browser environment to work, like a chart or a map. This way, you can avoid rendering it server-side and instead use a simpler static version like an SVG or even a loading UI.

The rendering flow will be:

- SSR: Always render the fallback.
- CSR First Render: Always render the fallback.
- CSR Update: Update to render the actual component.
- CSR Future Renders: Always render the actual component, don't bother to render the fallback.

This component uses the `useHydrated` hook internally.

### ServerOnly

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/server-only`.

> [!NOTE]
> This depends on `react`.

The ServerOnly component is the opposite of the ClientOnly component, it lets you render the children element only on the server-side, avoiding rendering it the client-side.

You can provide a fallback component to be used on CSR, and while optional, it's highly recommended to provide one to avoid content layout shift issues, unless you only render visually hidden elements.

```tsx
import { ServerOnly } from "remix-utils/server-only";

export default function Component() {
	return (
		<ServerOnly fallback={<ComplexComponentNeedingBrowserEnvironment />}>
			{() => <SimplerStaticVersion />}
		</ServerOnly>
	);
}
```

This component is handy to render some content only on the server-side, like a hidden input you can later use to know if JS has loaded.

Consider it like the `<noscript>` HTML tag but it can work even if JS failed to load but it's enabled on the browser.

The rendering flow will be:

- SSR: Always render the children.
- CSR First Render: Always render the children.
- CSR Update: Update to render the fallback component (if defined).
- CSR Future Renders: Always render the fallback component, don't bother to render the children.

This component uses the `useHydrated` hook internally.

### CORS

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/cors`.

The CORS function let you implement CORS headers on your loaders and actions so you can use them as an API for other client-side applications.

There are two main ways to use the `cors` function.

1. Use it on each loader/action where you want to enable it.
2. Apply it globally with [`corsMiddleware`](#cors-middleware) in `app/root.tsx`. That covers every route and every response, including responses thrown from loaders and actions.

If you want to use it on every loader/action, you can do it like this:

```ts
import { cors } from "remix-utils/cors";

export async function loader({ request }: Route.LoaderArgs) {
	let data = await getData(request);
	let response = json<LoaderData>(data);
	return await cors(request, response);
}
```

You could also do the `json` and `cors` call in one line.

```ts
import { cors } from "remix-utils/cors";

export async function loader({ request }: Route.LoaderArgs) {
	let data = await getData(request);
	return await cors(request, json<LoaderData>(data));
}
```

And because `cors` mutates the response, you can also call it and later return.

```ts
import { cors } from "remix-utils/cors";

export async function loader({ request }: Route.LoaderArgs) {
	let data = await getData(request);
	let response = json<LoaderData>(data);
	await cors(request, response); // this mutates the Response object
	return response; // so you can return it here
}
```

To apply CORS on every route, create a middleware and export it from a server module:

```ts
import { createCorsMiddleware } from "remix-utils/middleware/cors";

export const [corsMiddleware] = createCorsMiddleware();
```

Then add it to the `middleware` array in `app/root.tsx`:

```ts
import { corsMiddleware } from "~/middleware/cors.server";

export const middleware: Route.MiddlewareFunction[] = [corsMiddleware];
```

`corsMiddleware` runs for every request on the routes where it is mounted. Mounted from the root route, it sets CORS headers on responses returned by loaders and actions and on responses those functions throw.

> [!IMPORTANT]
> `entry.server` only covers document requests and does not handle responses thrown from loaders or actions. `handleRequest` runs for document renders only. `handleDataRequest` only sees single-fetch `.data` requests, and resource routes never pass through either function. A `Response` thrown from a loader or action (for example `throw new Response(...)` or `throw redirect(...)`) is sent without the headers `cors` would add. Use `corsMiddleware` in `app/root.tsx` to apply CORS to every route and every response.

See [CORS Middleware](#cors-middleware) to customize `origin`, `methods`, and the other options.

#### Options

Additionally, the `cors` function accepts a `options` object as a third optional argument. These are the options.

- `origin`: Configures the **Access-Control-Allow-Origin** CORS header.
  Possible values are:
  - `true`: Enable CORS for any origin (same as "\*")
  - `false`: Don't setup CORS
  - `string`: Set to a specific origin, if set to "\*" it will allow any origin
  - `RegExp`: Set to a RegExp to match against the origin
  - `Array<string | RegExp>`: Set to an array of origins to match against the
    string or RegExp
  - `Function`: Set to a function that will be called with the request origin
    and should return a boolean indicating if the origin is allowed or not.
    The default value is `true`.
- `methods`: Configures the **Access-Control-Allow-Methods** CORS header.
  The default value is `["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE"]`.
- `allowedHeaders`: Configures the **Access-Control-Allow-Headers** CORS header.
- `exposedHeaders`: Configures the **Access-Control-Expose-Headers** CORS header.
- `credentials`: Configures the **Access-Control-Allow-Credentials** CORS header.
- `maxAge`: Configures the **Access-Control-Max-Age** CORS header.

### CSRF

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/csrf-server` and `bunx shadcn@latest add @remix-utils/csrf-react`.

> [!NOTE]
> This depends on `react`, `@sdxc/crypto`, `@sdxc/result`, and React Router.

The CSRF related functions let you implement CSRF protection on your application.

This part of Remix Utils needs React and server-side code.

First create a new CSRF instance.

```ts
// app/utils/csrf.server.ts
import { CSRF } from "remix-utils/csrf/server";
import { createCookie } from "react-router"; // or cloudflare/deno

export const cookie = createCookie("csrf", {
	path: "/",
	httpOnly: true,
	secure: process.env.NODE_ENV === "production",
	sameSite: "lax",
	secrets: ["s3cr3t"],
});

export const csrf = new CSRF({
	cookie,
	// what key in FormData objects will be used for the token, defaults to `csrf`
	formDataKey: "csrf",
	// an optional secret used to sign the token, recommended for extra safety
	secret: "s3cr3t",
	// maximum form body size read during validate(), defaults to 1 MiB
	maxBodySize: 1024 * 1024,
});
```

Then you can use `csrf` to generate a new token.

```ts
import { csrf } from "~/utils/csrf.server";

export async function loader({ request }: Route.LoaderArgs) {
	let token = await csrf.generate();
}
```

You can customize the token size by passing the character length, the default one is 32.

```ts
let token = await csrf.generate(64); // customize token length
```

You will need to save this token in a cookie and also return it from the loader. For convenience, you can use the `CSRF#commitToken` helper.

```ts
import { csrf } from "~/utils/csrf.server";

export async function loader({ request }: Route.LoaderArgs) {
	let [token, cookieHeader] = await csrf.commitToken(request);
	return json({ token }, { headers: { "set-cookie": cookieHeader } });
}
```

> [!NOTE]
> You could do this on any route, but I recommend you to do it on the `root` loader.

Now that you returned the token and set it in a cookie, you can use the `AuthenticityTokenProvider` component to provide the token to your React components.

```tsx
import { AuthenticityTokenProvider } from "remix-utils/csrf/react";

let { csrf } = useLoaderData<LoaderData>();
return (
	<AuthenticityTokenProvider token={csrf}>
		<Outlet />
	</AuthenticityTokenProvider>
);
```

Render it in your `root` component and wrap the `Outlet` with it.

When you create a form in some route, you can use the `AuthenticityTokenInput` component to add the authenticity token to the form.

```tsx
import { Form } from "react-router";
import { AuthenticityTokenInput } from "remix-utils/csrf/react";

export default function Component() {
	return (
		<Form method="post">
			<AuthenticityTokenInput />
			<input type="text" name="something" />
		</Form>
	);
}
```

Note that the authenticity token is only really needed for a form that mutates the data somehow. If you have a search form making a GET request, you don't need to add the authenticity token there.

This `AuthenticityTokenInput` will get the authenticity token from the `AuthenticityTokenProvider` component and add it to the form as the value of a hidden input with the name `csrf`. You can customize the field name using the `name` prop.

```tsx
<AuthenticityTokenInput name="customName" />
```

You should only customize the name if you also changed it on `createAuthenticityToken`.

If you need to use `useFetcher` (or `useSubmit`) instead of `Form` you can also get the authenticity token with the `useAuthenticityToken` hook.

```tsx
import { useFetcher } from "react-router";
import { useAuthenticityToken } from "remix-utils/csrf/react";

export function useMarkAsRead() {
	let fetcher = useFetcher();
	let csrf = useAuthenticityToken();
	return function submit(data) {
		fetcher.submit({ csrf, ...data }, { action: "/api/mark-as-read", method: "post" });
	};
}
```

Finally, you need to validate the authenticity token in the action that received the request.

```ts
import { CSRFError } from "remix-utils/csrf/server";
import { redirectBack } from "remix-utils/redirect-back";
import { csrf } from "~/utils/csrf.server";

export async function action({ request }: Route.ActionArgs) {
	try {
		await csrf.validate(request);
	} catch (error) {
		if (error instanceof CSRFError) {
			// handle CSRF errors
		}
		// handle other possible errors
	}

	// here you know the request is valid
	return redirectBack(request, { fallback: "/fallback" });
}
```

When `CSRF#validate` receives a `Request`, it reads at most `maxBodySize` bytes (1 MiB by default) before parsing the form. Larger bodies throw a `CSRFError` with code `body_too_large`. If you need to parse the body as FormData yourself (e.g. to support file uploads) you can also call `CSRF#validate` with the FormData and Headers objects.

```ts
let formData = await parseMultiPartFormData(request);
try {
	await csrf.validate(formData, request.headers);
} catch (error) {
	// handle errors
}
```

> [!WARNING]
> If you call `CSRF#validate` with the request instance, but you already read its body, it will throw an error.

In case the CSRF validation fails, it will throw a `CSRFError` which can be used to correctly identify it against other possible errors that may get thrown.

The list of possible error messages are:

- `missing_token_in_cookie`: The request is missing the CSRF token in the cookie.
- `invalid_token_in_cookie`: The CSRF token is not valid (is not a string).
- `tampered_token_in_cookie`: The CSRF token doesn't match the signature.
- `missing_token_in_body`: The request is missing the CSRF token in the body (FormData).
- `mismatched_token`: The CSRF token in the cookie and the body don't match.
- `body_too_large`: The request body is larger than the configured maximum size.

You can use `error.code` to check one of the error codes above, and `error.message` to get a human friendly description.

> [!WARNING]
> Don't send those error messages to the end-user, they are meant to be used for debugging purposes only.

### Existing Search Params

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/existing-search-params`.

```ts
import { ExistingSearchParams } from "remix-utils/existing-search-params";
```

> [!NOTE]
> This depends on `react` and `react-router`

When you submit a GET form, the browser will replace all of the search params in the URL with your form data. This component copies existing search params into hidden inputs so they will not be overwritten.

The `exclude` prop accepts an array of search params to exclude from the hidden inputs

- add params handled by this form to this list
- add params from other forms you want to clear on submit

For example, imagine a table of data with separate form components for pagination and filtering and searching. Changing the page number should not affect the search or filter params.

```tsx
<Form>
	<ExistingSearchParams exclude={["page"]} />
	<button type="submit" name="page" value="1">
		1
	</button>
	<button type="submit" name="page" value="2">
		2
	</button>
	<button type="submit" name="page" value="3">
		3
	</button>
</Form>
```

By excluding the `page` param, from the search form, the user will return to the first page of search result.

```tsx
<Form>
	<ExistingSearchParams exclude={["q", "page"]} />
	<input type="search" name="q" />
	<button type="submit">Search</button>
</Form>
```

### External Scripts

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/external-scripts`.

> [!NOTE]
> This depends on `react`, and `react-router`.

If you need to load different external scripts on certain routes, you can use the `ExternalScripts` component together with the `ExternalScriptsFunction` and `ScriptDescriptor` types.

In the route you want to load the script add a `handle` export with a `scripts` method, type the `handle` to be `ExternalScriptsHandle`. This interface is let's you define `scripts` as either a function or an array.

If you want to define what scripts to load based on the loader data, you can use `scripts` as a function:

```ts
import { ExternalScriptsHandle } from "remix-utils/external-scripts";

type LoaderData = SerializeFrom<typeof loader>;

export let handle: ExternalScriptsHandle<LoaderData> = {
  scripts({ id, data, params, matches, location, parentsData }) {
    return [
      {
        src: "https://unpkg.com/htmx.org@1.9.6",
        integrity: "sha384-FhXw7b6AlE/jyjlZH5iHa/tTe9EpJ1Y55RjcgPbjeWMskSxZt1v9qkxLJWNJaGni",
        crossOrigin: 'anonymous"
      }
    ];
  },
};
```

If the list of scripts to load is static you can define `scripts` as an array directly.

```ts
import { ExternalScriptsHandle } from "remix-utils/external-scripts";

export let handle: ExternalScriptsHandle = {
  scripts: [
    {
      src: "https://unpkg.com/htmx.org@1.9.6",
      integrity: "sha384-FhXw7b6AlE/jyjlZH5iHa/tTe9EpJ1Y55RjcgPbjeWMskSxZt1v9qkxLJWNJaGni",
      crossOrigin: 'anonymous",
      preload: true, // use it to render a <link rel="preload"> for this script
    }
  ],
};
```

You can also import `ExternalScriptsFunction` and `ScriptDescriptor` interfaces yourself to build a custom handle type.

```ts
import { ExternalScriptsFunction, ScriptDescriptor } from "remix-utils/external-scripts";

interface AppHandle<LoaderData = unknown> {
	scripts?: ExternalScriptsFunction<LoaderData> | ScriptDescriptor[];
}

export let handle: AppHandle<LoaderData> = {
	scripts, // define scripts as a function or array here
};
```

Or you can extend the `ExternalScriptsHandle` interface.

```ts
import { ExternalScriptsHandle } from "remix-utils/external-scripts";

interface AppHandle<LoaderData = unknown> extends ExternalScriptsHandle<LoaderData> {
	// more handle properties here
}

export let handle: AppHandle<LoaderData> = {
	scripts, // define scripts as a function or array here
};
```

---

Then, in the root route, add the `ExternalScripts` component somewhere, usually you want to load it either inside `<head>` or at the bottom of `<body>`, either before or after the Remix's `<Scripts>` component.

If your app uses a CSP, pass a `nonce` prop to `ExternalScripts`.

Where exactly to place `<ExternalScripts />` will depend on your app, but a safe place is at the end of `<body>`.

```tsx
import { Links, LiveReload, Meta, Scripts, ScrollRestoration, useNonce } from "remix";
import { ExternalScripts } from "remix-utils/external-scripts";

type Props = { children: React.ReactNode; title?: string };

export function Document({ children, title }: Props) {
	let nonce = useNonce();
	return (
		<html lang="en">
			<head>
				<meta charSet="utf-8" />
				<meta name="viewport" content="width=device-width,initial-scale=1" />
				{title ? <title>{title}</title> : null}
				<Meta />
				<Links />
			</head>
			<body>
				{children}
				<ScrollRestoration />
				<ExternalScripts nonce={nonce} />
				<Scripts />
				<LiveReload />
			</body>
		</html>
	);
}
```

Now, any script you defined in the ScriptsFunction will be added to the HTML.

You could use this util together with `useShouldHydrate` to disable Remix scripts in certain routes but still load scripts for analytics or small features that need JS but don't need the full app JS to be enabled.

```tsx
let nonce = useNonce();
let shouldHydrate = useShouldHydrate();

return (
	<html lang="en">
		<head>
			<meta charSet="utf-8" />
			<meta name="viewport" content="width=device-width,initial-scale=1" />
			{title ? <title>{title}</title> : null}
			<Meta />
			<Links />
		</head>
		<body>
			{children}
			<ScrollRestoration />
			{shouldHydrate ? <Scripts /> : <ExternalScripts nonce={nonce} />}
			<LiveReload />
		</body>
	</html>
);
```

### useGlobalNavigationState

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/use-global-navigation-state`.

> [!NOTE]
> This depends on `react`, and `react-router`.

This hook allows you to read the value of `transition.state`, every `fetcher.state` in the app, and `revalidator.state`.

```ts
import { useGlobalNavigationState } from "remix-utils/use-global-navigation-state";

export function GlobalPendingUI() {
	let states = useGlobalNavigationState();

	if (state.includes("loading")) {
		// The app is loading.
	}

	if (state.includes("submitting")) {
		// The app is submitting.
	}

	// The app is idle
}
```

The return value of `useGlobalNavigationState` can be `"idle"`, `"loading"` or `"submitting"`

> [!NOTE]
> This is used by the hooks below to determine if the app is loading, submitting or both (pending).

### useGlobalPendingState

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/use-global-navigation-state`.

> [!NOTE]
> This depends on `react`, and `react-router`.

This hook lets you know if the global navigation, if one of any active fetchers is either loading or submitting, or if the revalidator is running.

```ts
import { useGlobalPendingState } from "remix-utils/use-global-navigation-state";

export function GlobalPendingUI() {
  let globalState = useGlobalPendingState();

  if (globalState === "idle") return null;
  return <Spinner />;
}
```

The return value of `useGlobalPendingState` is either `"idle"` or `"pending"`.

> [!NOTE]
> This hook combines the `useGlobalSubmittingState` and `useGlobalLoadingState` hooks to determine if the app is pending.

> [!NOTE]
> The `pending` state is a combination of the `loading` and `submitting` states introduced by this hook.

### useGlobalSubmittingState

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/use-global-navigation-state`.

> [!NOTE]
> This depends on `react`, and `react-router`.

This hook lets you know if the global transition or if one of any active fetchers is submitting.

```ts
import { useGlobalSubmittingState } from "remix-utils/use-global-navigation-state";

export function GlobalPendingUI() {
  let globalState = useGlobalSubmittingState();

  if (globalState === "idle") return null;
  return <Spinner />;
}
```

The return value of `useGlobalSubmittingState` is either `"idle"` or `"submitting"`.

### useGlobalLoadingState

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/use-global-navigation-state`.

> [!NOTE]
> This depends on `react`, and `react-router`.

This hook lets you know if the global transition, if one of any active fetchers is loading, or if the revalidator is running

```ts
import { useGlobalLoadingState } from "remix-utils/use-global-navigation-state";

export function GlobalPendingUI() {
  let globalState = useGlobalLoadingState();

  if (globalState === "idle") return null;
  return <Spinner />;
}
```

The return value of `useGlobalLoadingState` is either `"idle"` or `"loading"`.

### useHandle

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/use-handle`.

> [!NOTE]
> This depends on `react`, and `react-router`. Passing `schema` also depends on `@standard-schema/spec`.

`useHandle` reads one key from every active route `handle` and returns the values in route order.

The key can be a top-level name such as `"breadcrumb"` or a dot-notation path such as `"meta.title"`. The hook always returns an array. Use `.at(0)` for the first match and `.at(-1)` for the last one.

```ts
import { useHandle } from "remix-utils/use-handle";

export function PageTitle() {
	let breadcrumbs = useHandle("breadcrumb");
	let first = breadcrumbs.at(0);
	let title = useHandle("meta.title").at(-1);

	return (
		<header>
			<p>{String(first ?? "")}</p>
			<h1>{String(title ?? "")}</h1>
		</header>
	);
}
```

Routes that do not export a handle, or whose handle is `null` or not an object, are skipped. Missing keys and `undefined` values are skipped. Other falsy values (`false`, `0`, `""`, and `null`) are kept.

```ts
export let handle = { breadcrumb: "Posts", meta: { title: "Posts" } };
```

Pass `{ schema }` to validate each matched value with a synchronous [Standard Schema](https://standardschema.dev/). The schema describes one item, not the array. `useHandle` returns the schema output, so transformations are preserved.

```ts
import { useHandle } from "remix-utils/use-handle";
import { z } from "zod";

let breadcrumb = z.object({
	label: z.string(),
	to: z.string(),
});

export function Breadcrumbs() {
	let crumbs = useHandle("breadcrumb", { schema: breadcrumb });
	let first = crumbs.at(0);
	let last = crumbs.at(-1);
}
```

An invalid item throws. Async schemas throw because `useHandle` only supports synchronous schemas.

### useHydrated

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/use-hydrated`.

> [!NOTE]
> This depends on `react`.

This hook lets you detect if your component is already hydrated. This means the JS for the element loaded client-side and React is running.

With useHydrated, you can render different things on the server and client while ensuring the hydration will not have a mismatched HTML.

```ts
import { useHydrated } from "remix-utils/use-hydrated";

export function Component() {
  let isHydrated = useHydrated();

  if (isHydrated) {
    return <ClientOnlyComponent />;
  }

  return <ServerFallback />;
}
```

When doing SSR, the value of `isHydrated` will always be `false`. The first client-side render `isHydrated` will still be false, and then it will change to `true`.

After the first client-side render, future components rendered calling this hook will receive `true` as the value of `isHydrated`. This way, your server fallback UI will never be rendered on a route transition.

### useLocales

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/locales-react`.

> [!NOTE]
> This depends on `react`.

This hook lets you get the locales returned by the root loader. It follows a simple convention, your root loader return value should be an object with the key `locales`.

You can combine it with `getClientLocal` to get the locales on the root loader and return that. The return value of `useLocales` is a `Locales` type which is `string | string[] | undefined`.

```ts
import { useLocales } from "remix-utils/locales/react";
import { getClientLocales } from "remix-utils/locales/server";

// in the root loader
export async function loader({ request }: Route.LoaderArgs) {
  let locales = getClientLocales(request);
  return json({ locales });
}

// in any route (including root!)
export default function Component() {
  let locales = useLocales();
  let date = new Date();
  let dateTime = date.toISOString;
  let formattedDate = date.toLocaleDateString(locales, options);
  return <time dateTime={dateTime}>{formattedDate}</time>;
}
```

The return type of `useLocales` is ready to be used with the Intl API.

### useShouldHydrate

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/use-should-hydrate`.

> [!NOTE]
> This depends on `react-router` and `react`.

If you are building a Remix application where most routes are static, and you want to avoid loading client-side JS, you can use this hook, plus some conventions, to detect if one or more active routes needs JS and only render the Scripts component in that case.

In your document component, you can call this hook to dynamically render the Scripts component if needed.

```tsx
import type { ReactNode } from "react";
import { Links, LiveReload, Meta, Scripts } from "react-router";
import { useShouldHydrate } from "remix-utils/use-should-hydrate";

interface DocumentProps {
	children: ReactNode;
	title?: string;
}

export function Document({ children, title }: DocumentProps) {
	let shouldHydrate = useShouldHydrate();
	return (
		<html lang="en">
			<head>
				<meta charSet="utf-8" />
				<link rel="icon" href="/favicon.png" type="image/png" />
				{title ? <title>{title}</title> : null}
				<Meta />
				<Links />
			</head>
			<body>
				{children}
				{shouldHydrate && <Scripts />}
				<LiveReload />
			</body>
		</html>
	);
}
```

Now, you can export a `handle` object with the `hydrate` property as `true` in any route module.

```ts
export let handle = { hydrate: true };
```

This will mark the route as requiring JS hydration.

In some cases, a route may need JS based on the data the loader returned. For example, if you have a component to purchase a product, but only authenticated users can see it, you don't need JS until the user is authenticated. In that case, you can make `hydrate` be a function receiving your loader data.

```ts
export let handle = {
	hydrate(data: LoaderData) {
		return data.user.isAuthenticated;
	},
};
```

The `useShouldHydrate` hook will detect `hydrate` as a function and call it using the route data.

### getClientIPAddress

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/get-client-ip-address`.

> [!NOTE]
> This depends on `@sdxc/ip` and `@sdxc/result`.

This function receives a Request or Headers object and returns the client IP your proxy or edge reported, as an `IP` from `@sdxc/ip`, or `null`. Call `ip.toString()` for the canonical text (`203.0.113.42`, `2001:db8::1`).

```ts
import { getClientIPAddress } from "remix-utils/get-client-ip-address";

export async function loader({ request }: Route.LoaderArgs) {
	let ip = getClientIPAddress(request); // IP | null
	let address = ip?.toString() ?? null;
}
```

On Cloudflare Workers, a request whose runtime set `cf` is answered only from `CF-Connecting-IP`.

Single-address headers, which must all agree:

- CF-Connecting-IP
- Fly-Client-IP
- Fastly-Client-IP
- True-Client-IP
- X-Azure-ClientIP
- DO-Connecting-IP
- Oxygen-Buyer-IP
- X-Nf-Client-Connection-IP
- X-AppEngine-User-IP
- CloudFront-Viewer-Address
- X-Envoy-External-Address
- X-Real-IP
- X-Client-IP
- X-Cluster-Client-IP

`CloudFront-Viewer-Address` always ends in the viewer's port, including after an unbracketed IPv6 address, so that port is removed. An address without a port is rejected.

Forwarded lists, read from the right when no single-address header is present:

- Forwarded
- X-Forwarded-For
- X-Vercel-Forwarded-For

`Forwarded` follows [RFC 7239](https://datatracker.ietf.org/doc/html/rfc7239#section-4). `for` is case-insensitive, quotes and IPv6 brackets are removed, and a trailing port is dropped. `unknown` and obfuscated identifiers are not addresses. The list is split on every comma, so a quote opened in one element cannot swallow the next.

Addresses are parsed with `@sdxc/ip`. Leading-zero IPv4, zone identifiers, and anything that is not exactly one address are rejected. The `IP` prints as canonical text, so one address has one spelling.

> [!WARNING]
> Headers are trustworthy only behind a proxy that sets them and strips the ones the client sent. On a server exposed directly to the internet, treat the result as a hint. On local development the function is most likely to return `null`, because the browser does not send these headers.

### getClientLocales

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/locales-server`.

> [!NOTE]
> This depends on `intl-parse-accept-language`.

This function let you get the locales of the client (the user) who originated the request.

```ts
import { getClientLocales } from "remix-utils/locales/server";

export async function loader({ request }: Route.LoaderArgs) {
	// using the request
	let locales = getClientLocales(request);
	// or using the headers
	let locales = getClientLocales(request.headers);
}
```

The return value is a Locales type, which is `string | string[] | undefined`.

The returned locales can be directly used on the Intl API when formatting dates, numbers, etc.

```ts
import { getClientLocales } from "remix-utils/locales/server";
export async function loader({ request }: Route.LoaderArgs) {
	let locales = getClientLocales(request);
	let nowDate = new Date();
	let formatter = new Intl.DateTimeFormat(locales, {
		year: "numeric",
		month: "long",
		day: "numeric",
	});
	return json({ now: formatter.format(nowDate) });
}
```

The value could also be returned by the loader and used on the UI to ensure the user's locales is used on both server and client formatted dates.

### isPrefetch

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/is-prefetch`.

This function let you identify if a request was created because of a prefetch triggered by using `<Link prefetch="intent">` or `<Link prefetch="render">`.

This will let you implement a short cache only for prefetch requests so you [avoid the double data request](https://sergiodxa.com/articles/fix-double-data-request-when-prefetching-in-remix).

```ts
import { isPrefetch } from "remix-utils/is-prefetch";

export async function loader({ request }: Route.LoaderArgs) {
	let data = await getData(request);
	let headers = new Headers();

	if (isPrefetch(request)) {
		headers.set("Cache-Control", "private, max-age=5, smax-age=0");
	}

	return json(data, { headers });
}
```

### readFormData

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/read-form-data`.

`readFormData` parses a request as `FormData` without buffering more than `maxBodySize` bytes. `Request#formData()` buffers the whole body before returning, so a request with no `Content-Length` (a `Transfer-Encoding: chunked` body) can grow the process without bound.

```ts
import { BodyTooLargeError, readFormData } from "remix-utils/read-form-data";

export async function action({ request }: Route.ActionArgs) {
	try {
		let formData = await readFormData(request.clone(), { maxBodySize: 1024 * 1024 });
		// use formData, the original request body is still unread
	} catch (error) {
		if (error instanceof BodyTooLargeError) {
			return new Response("Payload Too Large", { status: 413 });
		}
		throw error;
	}
}
```

The default limit is 1 MiB. Pass `request.clone()` when later handlers still need to read the original request body. If `maxBodySize` is negative or not a finite number, `readFormData` throws a `RangeError`. If `request.signal` is already aborted, or aborts while the body is being read, the promise rejects with `request.signal.reason`.

CSRF validation and the Honeypot middleware use this helper internally.

### Responses

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/responses`.

#### Redirect Back

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/redirect-back`.

This function is a wrapper of the `redirect` helper from Remix. Unlike Remix's version, this one receives the whole request object as the first value and an object with the response init and a fallback URL.

The response created with this function will have the `Location` header pointing to the `Referer` header from the request, or if not available, the fallback URL provided in the second argument.

```ts
import { redirectBack } from "remix-utils/redirect-back";

export async function action({ request }: Route.ActionArgs) {
	throw redirectBack(request, { fallback: "/" });
}
```

This helper is most useful when used in a generic action to send the user to the same URL it was before.

#### Not Modified

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/responses`.

Helper function to create a Not Modified (304) response without a body and any header.

```ts
import { notModified } from "remix-utils/responses";

export async function loader({ request }: Route.LoaderArgs) {
	return notModified();
}
```

#### JavaScript

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/responses`.

Helper function to create a JavaScript file response with any header.

This is useful to create JS files based on data inside a Resource Route.

```ts
import { javascript } from "remix-utils/responses";

export async function loader({ request }: Route.LoaderArgs) {
	return javascript("console.log('Hello World')");
}
```

#### Stylesheet

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/responses`.

Helper function to create a CSS file response with any header.

This is useful to create CSS files based on data inside a Resource Route.

```ts
import { stylesheet } from "remix-utils/responses";

export async function loader({ request }: Route.LoaderArgs) {
	return stylesheet("body { color: red; }");
}
```

#### PDF

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/responses`.

Helper function to create a PDF file response with any header.

This is useful to create PDF files based on data inside a Resource Route.

```ts
import { pdf } from "remix-utils/responses";

export async function loader({ request }: Route.LoaderArgs) {
	return pdf(await generatePDF(request.formData()));
}
```

#### HTML

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/responses`.

Helper function to create a HTML file response with any header.

This is useful to create HTML files based on data inside a Resource Route.

```ts
import { html } from "remix-utils/responses";

export async function loader({ request }: Route.LoaderArgs) {
	return html("<h1>Hello World</h1>");
}
```

#### XML

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/responses`.

Helper function to create a XML file response with any header.

This is useful to create XML files based on data inside a Resource Route.

```ts
import { xml } from "remix-utils/responses";

export async function loader({ request }: Route.LoaderArgs) {
	return xml("<?xml version='1.0'?><catalog></catalog>");
}
```

#### Plain Text

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/responses`.

Helper function to create a TXT file response with any header.

This is useful to create TXT files based on data inside a Resource Route.

```ts
import { txt } from "remix-utils/responses";

export async function loader({ request }: Route.LoaderArgs) {
	return txt(`
    User-agent: *
    Allow: /
  `);
}
```

### Typed Cookies

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/typed-cookie`.

> [!NOTE]
> This depends on `@standard-schema/spec`, and React Router.

Cookie objects in Remix allows any type, the typed cookies from Remix Utils lets you use any Standard Schema compatible library to parse the cookie values and ensure they conform to a schema.

```ts
import { createCookie } from "react-router";
import { createTypedCookie } from "remix-utils/typed-cookie";
import { z } from "zod"; //or another Standard Schema compatible library

let cookie = createCookie("returnTo", cookieOptions);
// I recommend you to always add `nullable` to your schema, if a cookie didn't
// come with the request Cookie header Remix will return null, and it can be
// useful to remove it later when clearing the cookie
let schema = z.string().url().nullable();

// pass the cookie and the schema
let typedCookie = createTypedCookie({ cookie, schema });

// this will be a string and also a URL
let returnTo = await typedCookie.parse(request.headers.get("Cookie"));

// this will not pass the schema validation and throw a ZodError
await typedCookie.serialize("a random string that's not a URL");
// this will make TS yell because it's not a string, if you ignore it it will
// throw a ZodError
await typedCookie.serialize(123);
```

You could also use typed cookies with any sessionStorage mechanism from Remix.

```ts
let cookie = createCookie("session", cookieOptions);
let schema = z.object({ token: z.string().nullish() }).nullable();

let sessionStorage = createCookieSessionStorage({
	cookie: createTypedCookie({ cookie, schema }),
});

// if this works then the correct data is stored in the session
let session = sessionStorage.getSession(request.headers.get("Cookie"));

session.unset("token"); // remove a required key from the session

// this will throw a ZodError because the session is missing the required key
await sessionStorage.commitSession(session);
```

Now Zod will ensure the data you try to save to the session is valid removing any extra field and throwing if you don't set the correct data in the session.

> [!IMPORTANT]
> The session object is not really typed so doing session.get will not return the correct type, you can do `schema.parse(session.data)` to get the typed version of the session data.

You can also use async refinements in your schemas because typed cookies uses parseAsync method from Zod.

```ts
let cookie = createCookie("session", cookieOptions);

let schema = z
	.object({
		token: z.string().refine(async (token) => {
			let user = await getUserByToken(token);
			return user !== null;
		}, "INVALID_TOKEN"),
	})
	.nullable();

let sessionTypedCookie = createTypedCookie({ cookie, schema });

// this will throw if the token stored in the cookie is not valid anymore
sessionTypedCookie.parse(request.headers.get("Cookie"));
```

Finally, to be able to delete a cookie, you can add `.nullable()` to your schema and serialize it with `null` as value.

```ts
// Set the value as null and expires as current date - 1 second so the browser expires the cookie
await typedCookie.serialize(null, { expires: new Date(Date.now() - 1) });
```

If you didn't add `.nullable()` to your schema, you will need to provide a mock value and set the expires date to the past.

```ts
let cookie = createCookie("returnTo", cookieOptions);
let schema = z.string().url().nullable();

let typedCookie = createTypedCookie({ cookie, schema });

await typedCookie.serialize("some fake url to pass schema validation", {
	expires: new Date(Date.now() - 1),
});
```

### Server-Sent Events

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/sse-server` and `bunx shadcn@latest add @remix-utils/sse-react`.

> [!NOTE]
> This depends on `react`.

Server-Sent Events are a way to send data from the server to the client without the need for the client to request it. This is useful for things like chat applications, live updates, and more.

There are two utils provided to help with the usage inside Remix:

- `eventStream`
- `useEventSource`

The `eventStream` function is used to create a new event stream response needed to send events to the client. This must live in a [Resource Route](https://remix.run/docs/en/1.18.1/guides/resource-routes).

```ts
// app/routes/sse.time.ts
import { eventStream } from "remix-utils/sse/server";

export async function loader({ request }: Route.LoaderArgs) {
	return eventStream(request.signal, function setup(send) {
		let intervalId = setInterval(() => {
			send({ event: "time", data: new Date().toISOString() });
		}, 1000);

		return () => void clearInterval(intervalId); // Cleanup function
	});
}
```

Then, inside any component, you can use the `useEventSource` hook to connect to the event stream.

```tsx
// app/components/counter.ts
import { useEventSource } from "remix-utils/sse/react";

function Counter() {
	// Here `/sse/time` is the resource route returning an eventStream response
	let time = useEventSource("/sse/time", { event: "time" });

	if (!time) return null;

	return (
		<time dateTime={time}>
			{new Date(time).toLocaleTimeString("en", {
				minute: "2-digit",
				second: "2-digit",
				hour: "2-digit",
			})}
		</time>
	);
}
```

The `event` name in both the event stream and the hook is optional, in which case it will default to `message`, if defined you must use the same event name in both sides, this also allows you to emit different events from the same event stream.

For Server-Sent Events to work, your server must support HTTP streaming. If you don't get SSE to work check if your deployment platform has support for it.

Because SSE count towards the limit of HTTP connections per domain, the `useEventSource` hook keeps a global map of connections based on the URL and `withCredentials`. As long as they are the same, the hook will open a single SSE connection and share it between instances of the hook. Creating a new `URL` with the same href does not open another connection.

Set `withCredentials` to `true` to include cookies on a cross-origin stream. Omit it to leave the browser default unchanged.

Once there are no more instances of the hook re-using a connection, it will be closed and removed from the map.

You can use the `<EventSourceProvider />` component to control the map.

```tsx
let map: EventSourceMap = new Map();
return (
	<EventSourceProvider value={map}>
		<YourAppOrPartOfIt />
	</EventSourceProvider>
);
```

This way, you can overwrite the map with a new one for a specific part of your app. Note that this provider is optional and a default map will be used if you don't provide one.

### Rolling Cookies

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/rolling-cookie`.

> [!NOTE]
> This depends on `zod`, and React Router.

Rolling cookies allows you to prolong the expiration of a cookie by updating the expiration date of every cookie.

The `rollingCookie` function is prepared to be used in `entry.server` exported function to update the expiration date of a cookie if no loader set it.

For document request you can use it on the `handleRequest` function:

```ts
import { rollingCookie } from "remix-utils/rolling-cookie";

import { sessionCookie } from "~/session.server";

export default function handleRequest(
	request: Request,
	responseStatusCode: number,
	responseHeaders: Headers,
	remixContext: EntryContext,
) {
	await rollingCookie(sessionCookie, request, responseHeaders);

	return isbot(request.headers.get("user-agent"))
		? handleBotRequest(request, responseStatusCode, responseHeaders, remixContext)
		: handleBrowserRequest(request, responseStatusCode, responseHeaders, remixContext);
}
```

And for data request you can do it on the `handleDataRequest` function:

```ts
import { rollingCookie } from "remix-utils/rolling-cookie";

export let handleDataRequest: HandleDataRequestFunction = async (
	response: Response,
	{ request },
) => {
	let cookieValue = await sessionCookie.parse(responseHeaders.get("set-cookie"));
	if (!cookieValue) {
		cookieValue = await sessionCookie.parse(request.headers.get("cookie"));
		responseHeaders.append("Set-Cookie", await sessionCookie.serialize(cookieValue));
	}

	return response;
};
```

> [!NOTE] > [Read more about rolling cookies in Remix](https://sergiodxa.com/articles/add-rolling-sessions-to-remix).

### Named actions

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/named-action`.

> [!NOTE]
> This depends on React Router.

It's common to need to handle more than one action in the same route, there are many options here like [sending the form to a resource route](https://sergiodxa.com/articles/multiple-forms-per-route-in-remix#using-resource-routes) or using an [action reducer](https://sergiodxa.com/articles/multiple-forms-per-route-in-remix#the-action-reducer-pattern), the `namedAction` function uses some conventions to implement the action reducer pattern.

```tsx
import { namedAction } from "remix-utils/named-action";

export async function action({ request }: Route.ActionArgs) {
	return namedAction(await request.formData(), {
		async create() {
			// do create
		},
		async update() {
			// do update
		},
		async delete() {
			// do delete
		},
	});
}

export default function Component() {
	return (
		<>
			<Form method="post">
				<input type="hidden" name="intent" value="create" />
				...
			</Form>

			<Form method="post">
				<input type="hidden" name="intent" value="update" />
				...
			</Form>

			<Form method="post">
				<input type="hidden" name="intent" value="delete" />
				...
			</Form>
		</>
	);
}
```

This function can follow this convention:

You can pass a FormData object to the `namedAction`, then it will try to find a field named `intent` and use the value as the action name.

If, in any case, the action name is not found, the `actionName` then the library will try to call an action named `default`, similar to a `switch` in JavaScript.

If the `default` is not defined it will throw a ReferenceError with the message `Action "${name}" not found`.

If the library couldn't found the name at all, it will throw a ReferenceError with the message `Action name not found`

### Preload Route Assets

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/preload-route-assets`.

> [!CAUTION]
> This can potentialy create big `Link` header and can cause extremely hard to debug issues. Some provider's load balancers have set certain buffer for parsing outgoing response's headers and thanks to `preloadRouteAssets` you can easily reach that in a medium sized application.
> Your load balancer can randomly stop responding or start throwing 502 error.
> To overcome this either don't use `preloadRouteAssets`, set bigger buffer for processing response headers if you own the loadbalancer or use the `experimentalMinChunkSize` option in Vite config (this does not solve the issue permanently, only delays it)

The `Link` header allows responses to push to the browser assets that are needed for the document, this is useful to improve the performance of the application by sending those assets earlier.

Once Early Hints is supported this will also allows you to send the assets even before the document is ready, but for now you can benefit to send assets to preload before the browser parse the HTML.

You can do this with the functions `preloadRouteAssets`, `preloadLinkedAssets` and `preloadModuleAssets`.

All functions follows the same signature:

```ts
import {
  preloadRouteAssets,
  preloadLinkedAssets,
  preloadModuleAssets,
} from "remix-utils/preload-route-assets";

// entry.server.tsx
export default function handleRequest(
  request: Request,
  statusCode: number,
  headers: Headers,
  context: EntryContext,
) {
  let markup = renderToString(
    <RemixServer context={context} url={request.url} />,
  );
  headers.set("Content-Type", "text/html");

  preloadRouteAssets(context, headers); // add this line
  // preloadLinkedAssets(context, headers);
  // preloadModuleAssets(context, headers);

  return new Response("<!DOCTYPE html>" + markup, {
    status: statusCode,
    headers: headers,
  });
}
```

The `preloadRouteAssets` is a combination of both `preloadLinkedAssets` and `preloadModuleAssets` so you can use it to preload all assets for a route, if you use this one you don't need the other two

The `preloadLinkedAssets` function will preload any link with `rel: "preload"` added with the Remix's `LinkFunction`, so you can configure assets to preload in your route and send them in the headers automatically. It will additionally preload any linked stylesheet file (with `rel: "stylesheet"`) even if not preloaded so it will load faster. `fetchPriority` (`"high"`, `"low"`, or `"auto"`) on the descriptor is copied to the `Link` header as `fetchpriority`. When the descriptor omits it, the parameter is left off. React Router's `LinkDescriptor` does not declare `fetchPriority` yet; the property is still read at runtime, so widen the link type if TypeScript reports an excess property.

The `preloadModuleAssets` function will preload all the JS files Remix adds to the page when hydrating it, Remix already renders a `<link rel="modulepreload">` for each now before the `<script type="module">` used to start the application, this will use Link headers to preload those assets.

### Safe Redirects

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/safe-redirect`.

When performing a redirect, if the URL is user provided we can't trust it, if you do you're opening a vulnerability to phishing scam by allowing bad actors to redirect the user to malicious websites.

```
https://remix.utills/?redirectTo=https://malicious.app
```

To help you prevent this Remix Utils gives you a `safeRedirect` function which can be used to check if the URL is "safe".

> [!NOTE]
> In this context, safe means a pathname inside the same app: it starts with `/` but not `//` or `/\`, it does not contain `..`, and it does not contain ASCII control characters. Browsers strip tab and newline before parsing a URL, so `/\t/evil.example` would otherwise become the protocol-relative URL `//evil.example`.

```ts
import { safeRedirect } from "remix-utils/safe-redirect";

export async function loader({ request }: Route.LoaderArgs) {
	let { searchParams } = new URL(request.url);
	let redirectTo = searchParams.get("redirectTo");
	return redirect(safeRedirect(redirectTo, "/home"));
}
```

The second argumento of `safeRedirect` is the default redirect which by when not configured is `/`, this lets you tell `safeRedirect` where to redirect the user if the value is not safe.

### JSON Hash Response

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/json-hash`.

When returning a `json` from a `loader` function, you may need to get data from different DB queries or API requests, typically you would something like this

```ts
export async function loader({ params }: LoaderData) {
	let postId = z.string().parse(params.postId);
	let [post, comments] = await Promise.all([getPost(), getComments()]);
	return json({ post, comments });

	async function getPost() {
		/* … */
	}
	async function getComments() {
		/* … */
	}
}
```

The `jsonHash` function lets you define those functions directly in the `json`, reducing the need to create extra functions and variables.

```ts
import { jsonHash } from "remix-utils/json-hash";

export async function loader({ params }: LoaderData) {
	let postId = z.string().parse(params.postId);
	return jsonHash({
		async post() {
			// Implement me
		},
		async comments() {
			// Implement me
		},
	});
}
```

It also calls your functions using `Promise.all` so you can be sure the data is retrieved in parallel.

Additionally, you can pass non-async functions, values and promises.

```ts
import { jsonHash } from "remix-utils/json-hash";

export async function loader({ params }: LoaderData) {
	let postId = z.string().parse(params.postId);
	return jsonHash({
		postId, // value
		comments: getComments(), // Promise
		slug() {
			// Non-async function
			return postId.split("-").at(1); // get slug from postId param
		},
		async post() {
			// Async function
			return await getPost(postId);
		},
	});

	async function getComments() {
		/* … */
	}
}
```

The result of `jsonHash` is a `TypedResponse` and it's correctly typed so using it with `typeof loader` works flawlessly.

```ts
export default function Component() {
	// all correctly typed
	let { postId, comments, slug, post } = useLoaderData<typeof loader>();

	// more code…
}
```

### Delegate Anchors to Remix

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/use-delegated-anchors`.

When using Remix, you can use the `<Link>` component to navigate between pages. However, if you have a `<a href>` that links to a page in your app, it will cause a full page refresh. This can be what you want, but sometimes you want to use client-side navigation here instead.

The `useDelegatedAnchors` hook lets you add client-side navigation to anchor tags in a portion of your app. This can be specially useful when working with dynamic content like HTML or Markdown from a CMS.

```tsx
import { useDelegatedAnchors } from "remix-utils/use-delegated-anchors";

export async function loader() {
	let content = await fetchContentFromCMS();
	return json({ content });
}

export default function Component() {
	let { content } = useLoaderData<typeof loader>();

	let ref = useRef<HTMLDivElement>(null);
	useDelegatedAnchors(ref);

	return <article ref={ref} dangerouslySetInnerHTML={{ __html: content }} />;
}
```

Anchors that should keep the browser's native behavior can opt out with the `data-no-delegate` attribute. The hook resolves the clicked `<a>` (the click may land on an element inside it) and, when that anchor has `data-no-delegate`, skips `navigate()` so the browser handles the click. Use this for resource routes and for links that need a full document reload, including React Router `<Link reloadDocument>`.

```html
<a href="/resource-route" data-no-delegate>Resource route</a>
```

```tsx
<Link to="/resource-route" reloadDocument data-no-delegate>
	Resource route
</Link>
```

Pass React Router's `NavigateOptions` as the second argument to control that client-side navigation. This includes `viewTransition`, `replace`, and `preventScrollReset`.

```tsx
let ref = useRef<HTMLDivElement>(null);
useDelegatedAnchors(ref, { viewTransition: true });
```

### Prefetch Anchors

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/use-delegated-anchors`.

If additionally you want to be able to prefetch your anchors you can use the `PrefetchPageAnchors` components.

This components wraps your content with anchors inside, it detects any hovered anchor to prefetch it, and it delegates them to Remix.

```tsx
import { PrefetchPageAnchors } from "remix-utils/use-delegated-anchors";

export async function loader() {
	let content = await fetchContentFromCMS();
	return json({ content });
}

export default function Component() {
	let { content } = useLoaderData<typeof loader>();

	return (
		<PrefetchPageAnchors>
			<article ref={ref} dangerouslySetInnerHTML={{ __html: content }} />
		</PrefetchPageAnchors>
	);
}
```

`PrefetchPageAnchors` accepts the same navigate options and forwards them to every delegated anchor.

```tsx
<PrefetchPageAnchors options={{ viewTransition: true }}>
	<article dangerouslySetInnerHTML={{ __html: content }} />
</PrefetchPageAnchors>
```

Now you can see in your DevTools that when the user hovers an anchor it will prefetch it, and when the user clicks it will do a client-side navigation.

### Derive Fetcher Type

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/fetcher-type`.

> [!NOTE]
> This depends on `@remix-route/react`.

Derive the value of the deprecated `fetcher.type` from the fetcher and navigation data.

```ts
import { getFetcherType } from "remix-utils/fetcher-type";

function Component() {
	let fetcher = useFetcher();
	let navigation = useNavigation();
	let fetcherType = getFetcherType(fetcher, navigation);
	useEffect(() => {
		if (fetcherType === "done") {
			// do something once the fetcher is done submitting the data
		}
	}, [fetcherType]);
}
```

You can also use the React Hook API which let's you avoid calling `useNavigation`.

```ts
import { useFetcherType } from "remix-utils/fetcher-type";

function Component() {
	let fetcher = useFetcher();
	let fetcherType = useFetcherType(fetcher);
	useEffect(() => {
		if (fetcherType === "done") {
			// do something once the fetcher is done submitting the data
		}
	}, [fetcherType]);
}
```

If you need to pass the fetcher type around, you can also import `FetcherType` type.

```ts
import { type FetcherType } from "remix-utils/fetcher-type";

function useCallbackOnDone(type: FetcherType, cb) {
	useEffect(() => {
		if (type === "done") cb();
	}, [type, cb]);
}
```

### respondTo for Content Negotiation

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/respond-to` and `bunx shadcn@latest add @remix-utils/parse-accept-header`.

If you're building a resource route and wants to send a different response based on what content type the client requested (e.g. send the same data as PDF or XML or JSON), you will need to implement content negotiation, this can be done with the `respondTo` header.

```ts
import { respondTo } from "remix-utils/respond-to";

export async function loader({ request }: Route.LoaderArgs) {
  // do any work independent of the response type before respondTo
  let data = await getData(request);

  let headers = new Headers({ vary: "accept" });

  // Here we will decide how to respond to different content types
  return respondTo(request, {
    // The handler can be a subtype handler, in `text/html` html is the subtype
    html() {
      // We can call any function only really need to respond to this
      // content-type
      let body = ReactDOMServer.renderToString(<UI {...data} />);
      headers.append("content-type", "text/html");
      return new Response(body, { headers });
    },
    // It can also be a highly specific type
    async "application/rss+xml"() {
      // we can do more async work inside this code if needed
      let body = await generateRSSFeed(data);
      headers.append("content-type", "application/rss+xml");
      return new Response(body, { headers });
    },
    // Or a generic type
    async text() {
      // To respond to any text type, e.g. text/plain, text/csv, etc.
      let body = generatePlain(data);
      headers.append("content-type", "text/plain");
      return new Response(body, { headers });
    },
    // The default will be used if the accept header doesn't match any of the
    // other handlers
    default() {
      // Here we could have a default type of response, e.g. use json by
      // default, or we can return a 406 which means the server can't respond
      // with any of the requested content types
      return new Response("Not Acceptable", { status: 406 });
    },
  });
}
```

Now, the `respondTo` function will check the `Accept` header and call the correct handler, to know which one to call it will use the `parseAcceptHeader` function also exported from Remix Utils

```ts
import { parseAcceptHeader } from "remix-utils/parse-accept-header";

let parsed = parseAcceptHeader(
	"text/html, application/xhtml+xml, application/xml;q=0.9, image/webp, image/*, */*;q=0.8",
);
```

The result is an array with the type, subtype and extra params (e.g. the `q` value). The order will be the same encountered in the header, in the example aabove `text/html` will be the first, followed by `application/xhtml+xml`.

This means that the `respondTo` helper will prioritize any handler that match `text/html`, in our example above, that will be the `html` handler, but if we remove it then the `text` handler will be called instead.67

### Form Honeypot

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/honeypot-server` and `bunx shadcn@latest add @remix-utils/honeypot-react`.

> [!NOTE]
> This depends on `react` and `@sdxc/crypto`.

Honeypot is a simple technique to prevent spam bots from submitting forms. It works by adding a hidden field to the form that bots will fill, but humans won't.

There's a pair of utils in Remix Utils to help you implement this.

First, create a `honeypot.server.ts` where you will instantiate and configure your Honeypot.

```tsx
import { Honeypot } from "remix-utils/honeypot/server";

// Create a new Honeypot instance, the values here are the defaults, you can
// customize them
export const honeypot = new Honeypot({
	randomizeNameFieldName: false,
	nameFieldName: "name__confirm",
	validFromFieldName: "from__confirm", // null to disable it
	encryptionSeed: undefined, // Ideally it should be unique even between processes
	strict: false, // true to throw SpamError when honeypot fields are missing
	maxBodySize: 1024 * 1024, // used by the honeypot middleware when reading form bodies
});
```

`strict` defaults to `false`. `honeypot.check` then skips validation when neither `nameFieldName` nor `validFromFieldName` is present in the `FormData`. That lets one action serve forms that do not render `HoneypotInputs`, such as forms behind a login. Set `strict: true` to require those fields. A missing honeypot field throws a `SpamError` with the message `"Missing honeypot input"`.

Then, in your `app/root` loader, call `honeypot.getInputProps()` and return it.

```ts
// app/root.tsx
import { honeypot } from "~/honeypot.server";

export async function loader() {
	// more code here
	return json({ honeypotInputProps: await honeypot.getInputProps() });
}
```

And in the `app/root` component render the `HoneypotProvider` component wrapping the rest of the UI.

```tsx
import { HoneypotProvider } from "remix-utils/honeypot/react";

export default function Component() {
	// more code here
	return (
		// some JSX
		<HoneypotProvider {...honeypotInputProps}>
			<Outlet />
		</HoneypotProvider>
		// end that JSX
	);
}
```

Now, in every public form you want protect against spam (like a login form), render the `HoneypotInputs` component.

```tsx
import { HoneypotInputs } from "remix-utils/honeypot/react";

function SomePublicForm() {
	return (
		<Form method="post">
			<HoneypotInputs label="Please leave this field blank" />
			{/* more inputs and some buttons */}
		</Form>
	);
}
```

> [!NOTE]
> The label value above is the default one, use it to allow the label to be localized, or remove it if you don't want to change it.

Hide the honeypot using a `className` in the main stylesheet to make it harder for bots to detect that inputs are hidden.

```tsx
function SomePublicForm() {
	return (
		<Form method="post">
			<HoneypotInputs label="Please leave this field blank" className="your-css-class" />
			{/* more inputs and some buttons */}
		</Form>
	);
}
```

```CSS
.your-css-class { display: none }
```

Finally, in the action the form submits to, you can call `honeypot.check`.

```ts
import { SpamError } from "remix-utils/honeypot/server";
import { honeypot } from "~/honeypot.server";

export async function action({ request }) {
	let formData = await request.formData();
	try {
		await honeypot.check(formData);
	} catch (error) {
		if (error instanceof SpamError) {
			// handle spam requests here
		}
		// handle any other possible error here, e.g. re-throw since nothing else
		// should be thrown
	}
	// the rest of your action
}
```

### Sec-Fetch Parsers

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/sec-fetch`.

> [!NOTE]
> This depends on `zod`.

The `Sec-Fetch` headers include information about the request, e.g. where is the data going to be used, or if it was initiated by the user.

You can use the `remix-utils/sec-fetch` utils to parse those headers and get the information you need.

```ts
import { fetchDest, fetchMode, fetchSite, isUserInitiated } from "remix-utils/sec-fetch";
```

#### Sec-Fetch-Dest

The `Sec-Fetch-Dest` header indicates the destination of the request, e.g. `document`, `image`, `script`, etc.

If the value is `empty` it means it will be used by a `fetch` call, this means you can differentiate between a request made with and without JS by checking if it's `document` (no JS) or `empty` (JS enabled).

```ts
import { fetchDest } from "remix-utils/sec-fetch";

export async function action({ request }: Route.ActionArgs) {
	let data = await getDataSomehow();

	// if the request was made with JS, we can just return json
	if (fetchDest(request) === "empty") return json(data);
	// otherwise we redirect to avoid a reload to trigger a new submission
	return redirect(destination);
}
```

#### Sec-Fetch-Mode

The `Sec-Fetch-Mode` header indicates how the request was initiated, e.g. if the value is `navigate` it was triggered by the user loading the page, if the value is `no-cors` it could be an image being loaded.

```ts
import { fetchMode } from "remix-utils/sec-fetch";

export async function loader({ request }: Route.LoaderArgs) {
	let mode = fetchMode(request);
	// do something based on the mode value
}
```

#### Sec-Fetch-Site

The `Sec-Fetch-Site` header indicates where the request is being made, e.g. `same-origin` means the request is being made to the same domain, `cross-site` means the request is being made to a different domain.

```ts
import { fetchSite } from "remix-utils/sec-fetch";

export async function loader({ request }: Route.LoaderArgs) {
	let site = fetchSite(request);
	// do something based on the site value
}
```

#### Sec-Fetch-User

The `Sec-Fetch-User` header indicates if the request was initiated by the user, this can be used to differentiate between a request made by the user and a request made by the browser, e.g. a request made by the browser to load an image.

```ts
import { isUserInitiated } from "remix-utils/sec-fetch";

export async function loader({ request }: Route.LoaderArgs) {
	let userInitiated = isUserInitiated(request);
	// do something based on the userInitiated value
}
```

### Timers

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/timers`.

The timers utils gives you a way to wait a certain amount of time before doing something or to run some code every certain amount of time.

Using the `interval` combined with `eventStream` we could send a value to the client every certain amount of time. And ensure the interval is cancelled if the connection is closed.

```ts
import { eventStream } from "remix-utils/sse/server";
import { interval } from "remix-utils/timers";

export async function loader({ request }: Route.LoaderArgs) {
	return eventStream(request.signal, function setup(send) {
		let controller = new AbortController();

		async function run() {
			for await (let _ of interval(1000, {
				signal: AbortSignal.any([controller.signal, request.signal]),
			})) {
				send({ event: "time", data: new Date().toISOString() });
			}
		}

		run();

		return () => controller.abort(); // Cleanup function
	});
}
```

### Middleware

> [!NOTE]
> This depends on `react-router`, and specifically v7.9.0 or later.

Since React Router v7.9.0 you can use middleware to run code before and after the routes loaders and actions. In Remix Utils some middleware are provided to help you with common tasks.

#### Session Middleware

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/middleware-session`.

The session middleware let's you save a session object in the Router context so you can access it in any loader and ensure you're always working with the same Session instance.

> [!WARNING]
> **v11.** `createSessionMiddleware(sessionStorage, shouldCommit)` keeps the same arguments. `getSession()` still returns one session object for the whole request, and that object still implements React Router's `Session`, so `get`, `set`, `flash`, `unset`, `has`, `id`, `data`, and `isSession()` work as before.
>
> The object is now a managed session. It is not the internal session created by `SessionStorage.getSession`, so referential equality with that internal object no longer holds. Call `session.destroy()` to end the session, or `session.renew()` after a privilege change to issue a new session id. The middleware performs that choice when the request ends instead of always committing the original session. That always-commit behavior is what blocked logout and session-id rotation.
>
> `destroy()` and `renew()` run even when `shouldCommit` returns `false`. `shouldCommit` only applies to an ordinary commit.

```ts
import { createSessionMiddleware } from "remix-utils/middleware/session";
```

To use it, you need to create a session storage object and pass it to the middleware.

```ts
import { createCookieSessionStorage } from "react-router";

let sessionStorage = createCookieSessionStorage({
	cookie: createCookie("session", { path: "/", sameSite: "lax" }),
});

let [sessionMiddleware, getSession] = createSessionMiddleware(sessionStorage);
```

Then you can use the `sessionMiddleware` in your `app/root.tsx` function.

```ts
import { sessionMiddleware } from "~/middleware/session.server";

export const middleware: Route.MiddlewareFunction[] = [sessionMiddleware];
```

And you can use the `getSession` function in your loaders to get the session object.

```ts
import { getSession } from "~/middleware/session.server";

export async function loader({ context }: Route.LoaderArgs) {
	let session = await getSession(context);
	let user = await getUser();
	session.set("user", user);
	return json({ user });
}
```

By default the middleware will automaticaly commit the session at the end of the request, but you can customize this behavior by passing a second argument to the `createSessionMiddleware` function.

```ts
let [sessionMiddleware, getSession] = createSessionMiddleware(sessionStorage, shouldCommit);
```

The `shouldCommit` function will be called at the end of the request with the previous session data and the session data before the request, if it returns `true` the session will be committed, if it returns `false` the session will be discarded.

If you want to commit the session only if the session data changed you can use a library like `dequal` to compare the session data.

```ts
import { dequal } from "dequal";

let [sessionMiddleware, getSession] = createSessionMiddleware(
	sessionStorage,
	(previous, next) => !dequal(previous, next), // Only commit if session changed
);
```

Or you can use a custom function to compare the session data, maybe only if some specific fields changed.

```ts
let [sessionMiddleware, getSession] = createSessionMiddleware(sessionStorage, (previous, next) => {
	return current.user.id !== previous.user.id;
});
```

##### Destroying a session

Call `session.destroy()` to end the session, for example on logout. When the request finishes, the middleware calls `sessionStorage.destroySession(session)` and appends the returned `Set-Cookie` header. It does not call `commitSession`, so the session you just deleted is not written back.

```ts
import { redirect } from "react-router";
import { getSession } from "~/middleware/session.server";

export async function action({ context }: Route.ActionArgs) {
	getSession(context).destroy();
	return redirect("/login");
}
```

`destroy()` after `renew()` drops the replacement session and destroys the session id the request started with.

##### Renewing the session id

Call `session.renew()` after a privilege change, such as a successful login, to prevent [session fixation](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html#renew-the-session-id-after-any-privilege-level-change). The managed session keeps its data, including flash data and anything you set before or after `renew()`. When the request finishes, the middleware destroys the previous session id and commits a new session.

```ts
import { redirect } from "react-router";
import { getSession } from "~/middleware/session.server";

export async function action({ context }: Route.ActionArgs) {
	let session = getSession(context);
	session.set("userId", user.id);
	session.renew();
	return redirect("/dashboard");
}
```

On id-backed session storage (memory, Redis, a database), the previous id is deleted and the new cookie carries a new id. On cookie session storage the id is the cookie itself, so the committed cookie replaces the previous one. Put the new privilege in the session before `renew()` so that cookie value changes.

The `Set-Cookie` from `destroySession` is not sent on renew, because that header expires the cookie. Only the committed session's cookie is sent.

Calling `renew()` after `destroy()` throws.

#### Logger Middleware

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/middleware-logger`.

The logger middleware let's you log the request and response information to the console, this can be useful to debug issues with the request and response.

```ts
import { createLoggerMiddleware } from "remix-utils/middleware/logger";

export const [loggerMiddleware] = createLoggerMiddleware();
```

To use it, you need to add it to the `middleware` array in your `app/root.tsx` file.

```ts
import { loggerMiddleware } from "~/middleware/logger.server";
export const middleware: Route.MiddlewareFunction[] = [loggerMiddleware];
```

Now, every request and response will be logged to the console.

The logger middleware can be customized by passing an options object to the `createLoggerMiddleware` function.

```ts
let [loggerMiddleware] = createLoggerMiddleware({
	logger: console,
	precision: 2,
	formatMessage(request, response, time) {
		return `${request.method} ${request.url} - ${response.status} - ${time}ms`;
	},
});
```

The `logger` option let's you pass a custom logger, the `precision` option let's you set the number of decimal places to use in the response time, and the `formatMessage` option let's you customize the message that will be logged.

#### Server Timing Middleware

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/middleware-server-timing`.

> [!NOTE]
> This depends on `@sdxc/server-timing`.

The server timing middleware let's you add a `Server-Timing` header to the response with the time it took to run the loaders and actions.

```ts
import { createServerTimingMiddleware } from "remix-utils/middleware/server-timing";

export const [serverTimingMiddleware, getTimingCollector] = createServerTimingMiddleware();
```

To use it, you need to add it to the `middleware` array in your `app/root.tsx` file.

```ts
import { serverTimingMiddleware } from "~/middleware/server-timing.server";

export const middleware: Route.MiddlewareFunction[] = [serverTimingMiddleware];
```

And you can use the `getTimingCollector` function in your loaders and actions to add timings to the response.

```ts
import { getTimingCollector } from "~/middleware/server-timing.server";

export async function loader({ context }: Route.LoaderArgs) {
	let collector = getTimingCollector(context);
	return await collector.measure("name", "optional description", async () => {
		return await getData();
	});
}
```

The `measure` function will measure the time it took to run the function passed as the last argument and add it to the `Server-Timing` header.

#### Singleton Middleware

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/middleware-singleton`.

The singleton middleware let's you create a singleton object that will be shared between loaders of a single requests.

This is specially useful to share objects that needs to be created only once per request, like a cache, but not shared between requests.

```ts
import { createSingletonMiddleware } from "remix-utils/middleware/singleton";

export const [singletonMiddleware, getSingleton] = createSingletonMiddleware({
	instantiator: () => new MySingletonClass(),
});
```

To use it, you need to add it to the `middleware` array in the route where you want to use it.

```ts
import { singletonMiddleware } from "~/middleware/singleton.server";
export const middleware: Route.MiddlewareFunction[] = [singletonMiddleware];
```

And you can use the `getSingleton` function in your loaders to get the singleton object.

```ts
import { getSingleton } from "~/middleware/singleton.server";

export async function loader({ context }: Route.LoaderArgs) {
	let singleton = getSingleton(context);
	let result = await singleton.method();
	// ...
}
```

The singleton middleware can be created with different classes and arguments, so you can have multiple singletons in the same request.

```ts
import { createSingletonMiddleware } from "remix-utils/middleware/singleton";

export const [singletonMiddleware, getSingleton] = createSingletonMiddleware({
	instantiator: () => new MySingletonClass("arg1", "arg2"),
});

export const [anotherSingletonMiddleware, getAnotherSingleton] = createSingletonMiddleware({
	instantiator: () => new AnotherSingletonClass("arg1", "arg2"),
});
```

And use it in a route like this.

```ts
import { singletonMiddleware, anotherSingletonMiddleware } from "~/middleware/singleton.server";

export const middleware: Route.MiddlewareFunction[] = [
	singletonMiddleware,
	anotherSingletonMiddleware,
];
```

You can also access the `request` and `context` objects in the `instantiator` function, so you can create the singleton based on the request or context.

```ts
import { createSingletonMiddleware } from "remix-utils/middleware/singleton";
import { MySingletonClass } from "~/singleton";

export const [singletonMiddleware, getSingleton] = createSingletonMiddleware({
	instantiator: (request, context) => {
		return new MySingletonClass(request, context);
	},
});
```

This can allows you to create a class that depends on the request, maybe to read the URL or body, or depends on the context, maybe to read the session or some other data.

#### Batcher Middleware

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/middleware-batcher`.

> [!NOTE]
> This depends on `@edgefirst-dev/batcher`.

The batcher middleware let's you get a per request instance of a batcher object that will dedupe and batch multiple calls to the same function.

This is specially useful to avoid making multiple API calls to the same endpoint in a single request, or DB queries. The batcher will call the function only once and return the same result to all calls.

```ts
import { createBatcherMiddleware } from "remix-utils/middleware/batcher";

export const [batcherMiddleware, getBatcher] = createBatcherMiddleware();
```

To use it, you need to add it to the `middleware` array in the route where you want to use it.

```ts
import { batcherMiddleware } from "~/middleware/batcher.server";
export const middleware: Route.MiddlewareFunction[] = [batcherMiddleware];
```

And you can use the `getBatcher` function in your loaders to get the batcher object.

```ts
import { getBatcher } from "~/middleware/batcher.server";

export async function loader({ context }: Route.LoaderArgs) {
	let batcher = getBatcher(context);
	let result = await batcher.batch("key", async () => {
		return await getData();
	});
	// ...
}
```

If you move your `batcher.batch` call to a separate function, you can use it in different route loaders and actions, and the batcher will still dedupe the calls.

```ts
import type { Batcher } from "remix-utils/middleware/batcher";
import { getData } from "~/data";

export function getDataBatched(batcher: Batcher) {
	return batcher.batch("key", async () => {
		return await getData();
	});
}
```

Then you can call it in any route loader who has access to the batcher.

```ts
import { getBatcher } from "~/middleware/batcher.server";
import { getDataBatched } from "~/data";

export async function loader({ context }: Route.LoaderArgs) {
	let batcher = getBatcher(context);
	let result = await getDataBatched(batcher);
	// ...
}
```

#### Context Storage Middleware

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/middleware-context-storage`.

The Context Storage middleware stores the Router context provider and request in AsyncLocalStorage and gives you functions to access it in your code.

```ts
import { createContextStorageMiddleware } from "remix-utils/middleware/context-storage";

export const [contextStorageMiddleware, getContext, getRequest] = createContextStorageMiddleware();
```

To use it, you need to add it to the `middleware` array in your `app/root.tsx` file.

```ts
import { contextStorageMiddleware } from "~/middleware/context-storage.server";

export const middleware: Route.MiddlewareFunction[] = [contextStorageMiddleware];
```

And you can use the `getContext` and `getRequest` functions in your function to get the context and request objects.

```ts
import { getContext, getRequest } from "~/middleware/context-storage.server";

export async function doSomething() {
	let context = getContext();
	let request = getRequest();
	// ...
}
```

Then call `doSomething` in any loader, action, or another middleware, and you will have access to the context and request objects without passing them around.

You can pair this with any other middleware that uses the context to simplify using their returned getters.

```ts
import { createBatcherMiddleware } from "remix-utils/middleware/batcher";
import { getContext } from "~/middleware/context-storage.server";

const [batcherMiddleware, getBatcherFromContext] = createBatcherMiddleware();

export { bathcherMiddleware };

export function getBatcher() {
	let context = getContext();
	return getBatcherFromContext(context);
}
```

Now instead of calling `getBatcher(context)` you can just call `getBatcher()` and it will return the batcher instance.

```ts
import { getBatcher } from "~/middleware/batcher.server";

export async function loader(_: Route.LoaderArgs) {
	let batcher = getBatcher();
	let result = await batcher.batch("key", async () => {
		return await getData();
	});
	// ...
}
```

#### Client IP Middleware

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/middleware-client-ip`.

> [!NOTE]
> This depends on `@sdxc/ip`, `@sdxc/result`, and React Router.

The client IP middleware reads the address your proxy or edge reported and stores the `IP` in the router context.

```ts
import { createClientIPMiddleware } from "remix-utils/middleware/client-ip";

export const [clientIPMiddleware, getClientIP] = createClientIPMiddleware();
```

To use it, add it to the `middleware` array in your `app/root.tsx` file.

```ts
import { clientIPMiddleware } from "~/middleware/client-ip.server";

export const middleware: Route.MiddlewareFunction[] = [clientIPMiddleware];
```

Then read the address in a loader or action. It is an `IP` from `@sdxc/ip`, or `null` when no single address can be trusted. The address comes from `getClientIPAddress`.

```ts
import { getClientIP } from "~/middleware/client-ip.server";

export async function loader({ context }: Route.LoaderArgs) {
	let ip = getClientIP(context);
	return { ip: ip?.toString() ?? null };
}
```

#### Request ID Middleware

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/middleware-request-id`.

The Request ID middleware generates a unique ID for each request and stores it in the Router context, this can be useful to log the request and response information and correlate them.

```ts
import { createRequestIDMiddleware } from "remix-utils/middleware/request-id";

export const [requestIDMiddleware, getRequestID] = createRequestIDMiddleware();
```

To use it, you need to add it to the `middleware` array in your `app/root.tsx` file.

```ts
import { requestIDMiddleware } from "~/middleware/request-id.server";

export const middleware: Route.MiddlewareFunction[] = [requestIDMiddleware];
```

And you can use the `getRequestID` function in your loaders, actions, and other middleware to get the request ID.

```ts
import { getRequestID } from "~/middleware/request-id.server";

export async function loader({ request }: Route.LoaderArgs) {
	let requestID = getRequestID();
	// ...
}
```

By default the request ID is a UUID, but you can customize it by passing a function to the `createRequestIDMiddleware` function.

```ts
import { createRequestIDMiddleware } from "remix-utils/middleware/request-id";

export const [requestIDMiddleware, getRequestID] = createRequestIDMiddleware({
	generator() {
		return Math.random().toString(36).slice(2);
	},
});
```

The middleware also gets the request ID from the `X-Request-ID` header if it's present, this can be useful to correlate requests between services.

If you want to use a different header you can pass the header name to the `createRequestIDMiddleware` function.

```ts
import { createRequestIDMiddleware } from "remix-utils/middleware/request-id";

export const [requestIDMiddleware, getRequestID] = createRequestIDMiddleware({
	header: "X-Correlation-ID",
});
```

You can disable this behaviour by passing `null` instead.

```ts
import { createRequestIDMiddleware } from "remix-utils/middleware/request-id";

export const [requestIDMiddleware, getRequestID] = createRequestIDMiddleware({
	header: null,
});
```

#### Basic Auth Middleware

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/middleware-basic-auth`.

> [!NOTE]
> This depends on `@sdxc/crypto` and `@sdxc/result`.

The Basic Auth middleware let's you add a basic authentication to your routes, this can be useful to protect routes that need to be private.

> [!WARNING]
> Basic Auth is not secure by itself, it should be used with HTTPS to ensure the username and password are encrypted. Do not use it to protect sensitive data, use a more secure method instead.

```ts
import { createBasicAuthMiddleware } from "remix-utils/middleware/basic-auth";

export const [basicAuthMiddleware] = createBasicAuthMiddleware({
	user: { username: "admin", password: "password" },
});
```

To use it, you need to add it to the `middleware` array in the route where you want to use it.

```ts
import { basicAuthMiddleware } from "~/middleware/basic-auth.server";
export const middleware: Route.MiddlewareFunction[] = [basicAuthMiddleware];
```

Now, when you access the route you will be prompted to enter the username and password.

The `realm` option let's you set the realm for the authentication, this is the name of the protected area.

```ts
import { createBasicAuthMiddleware } from "remix-utils/middleware/basic-auth";

export const [basicAuthMiddleware] = createBasicAuthMiddleware({
	realm: "My Realm",
	user: { username: "admin", password: "password" },
});
```

The `user` option let's you set the username and password to authenticate, you can also pass an array of users.

```ts
import { createBasicAuthMiddleware } from "remix-utils/middleware/basic-auth";

export const [basicAuthMiddleware] = createBasicAuthMiddleware({
	user: [
		{ username: "admin", password: "password" },
		{ username: "user", password: "password" },
	],
});
```

The `verifyUser` option let's you pass a function to verify the user, this can be useful to check the user against a database.

```ts
import { createBasicAuthMiddleware } from "remix-utils/middleware/basic-auth";

export const [basicAuthMiddleware] = createBasicAuthMiddleware({
	verifyUser(username, password) {
		let user = await getUser(username);
		if (!user) return false;
		return await verifyPassword(password, user.password);
	},
});
```

The `verifyUser` function should return `true` if the user is authenticated, and `false` otherwise.

In case of an invalid username or password the middleware will return a `401` status code with a `WWW-Authenticate` header.

```http
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Basic realm="My Realm"

Unauthorized
```

The `invalidUserMessage` option let's you customize the message sent when the user is invalid.

```ts
import { createBasicAuthMiddleware } from "remix-utils/middleware/basic-auth";

export const [basicAuthMiddleware] = createBasicAuthMiddleware({
	invalidUserMessage: "Invalid username or password",
	user: { username: "admin", password: "password" },
});
```

And this will be the response when the user is invalid.

```http
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Basic realm="My Realm"

Invalid username or password
```

You can also customize the `invalidUserMessage` by passing a function which will receive the Request and context objects.

```ts
import { createBasicAuthMiddleware } from "remix-utils/middleware/basic-auth";

export const [basicAuthMiddleware] = createBasicAuthMiddleware({
	invalidUserMessage({ request, context }) {
		// do something with request or context here
		return { message: `Invalid username or password for ${username}` };
	},
	user: { username: "admin", password: "password" },
});
```

In both cases, with a hard-coded value or a function, the invalid message can be a string or an object, if it's an object it will be converted to JSON.

```http
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Basic realm="My Realm"

{"message":"Invalid username or password"}
```

#### JWK Auth Middleware

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/middleware-jwk-auth`.

> [!NOTE]
> This depends on `@sdxc/jwt`.

The JWK Auth middleware let's you add a JSON Web Key authentication to your routes, this can be useful to protect routes that need to be private and will be accessed by other services.

> [!WARNING]
> JWK Auth is more secure than Basic Auth, but it should be used with HTTPS to ensure the token is encrypted.

```ts
import { createJWKAuthMiddleware } from "remix-utils/middleware/jwk-auth";

export const [jwkAuthMiddleware, getJWTPayload] = createJWKAuthMiddleware({
	jwksUri: "https://auth.example.com/.well-known/jwks.json",
});
```

The `jwksUri` option let's you set the URL to the JWKS endpoint, this is the URL where the public keys are stored.

To use the middleware, you need to add it to the `middleware` array in the route where you want to use it.

```ts
import { jwkAuthMiddleware } from "~/middleware/jwk-auth";
export const middleware: Route.MiddlewareFunction[] = [jwkAuthMiddleware];
```

Now, when you access the route it will check the JWT token in the `Authorization` header.

In case of an invalid token the middleware will return a `401` status code with a `WWW-Authenticate` header.

```http
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer realm="Secure Area"

Unauthorized
```

The `realm` option let's you set the realm for the authentication, this is the name of the protected area.

```ts
import { createJWKAuthMiddleware } from "remix-utils/middleware/jwk-auth";

export const [jwkAuthMiddleware] = createJWKAuthMiddleware({
	realm: "My Realm",
	jwksUri: "https://auth.example.com/.well-known/jwks.json",
});
```

If you want to customize the message sent when the token is invalid you can use the `invalidTokenMessage` option.

```ts
import { createJWKAuthMiddleware } from "remix-utils/middleware/jwk-auth";

export const [jwkAuthMiddleware] = createJWKAuthMiddleware({
	invalidTokenMessage: "Invalid token",
	jwksUri: "https://auth.example.com/.well-known/jwks.json",
});
```

And this will be the response when the token is invalid.

```http
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer realm="Secure Area"

Invalid token
```

You can also customize the `invalidTokenMessage` by passing a function which will receive the Request and context objects.

```ts
import { createJWKAuthMiddleware } from "remix-utils/middleware/jwk-auth";

export const [jwkAuthMiddleware] = createJWKAuthMiddleware({
	invalidTokenMessage({ request, context }) {
		// do something with request or context here
		return { message: `Invalid token` };
	},
	jwksUri: "https://auth.example.com/.well-known/jwks.json",
});
```

In both cases, with a hard-coded value or a function, the invalid message can be a string or an object, if it's an object it will be converted to JSON.

```http
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer realm="Secure Area"

{"message":"Invalid token"}
```

If you want to get the JWT payload in your loaders, actions, or other middleware you can use the `getJWTPayload` function.

```ts
import { getJWTPayload } from "~/middleware/jwk-auth.server";

export async function loader({ request }: Route.LoaderArgs) {
	let payload = getJWTPayload();
	// ...
}
```

And you can use the payload to get the subject, scope, issuer, audience, or any other information stored in the token.

##### With a Custom Header

If your app receives the JWT in a custom header instead of the `Authorization` header you can tell the middleware to look for the token in that header.

```ts
import { createJWKAuthMiddleware } from "remix-utils/middleware/jwk-auth";

export const [jwkAuthMiddleware, getJWTPayload] = createJWKAuthMiddleware({
	header: "X-API-Key",
});
```

Now use the middleware as usual, but now instead of looking for the token in the `Authorization` header it will look for it in the `X-API-Key` header.

```ts
import { jwkAuthMiddleware } from "~/middleware/jwk-auth";

export const middleware: Route.MiddlewareFunction[] = [jwkAuthMiddleware];
```

##### With a Cookie

If you save a JWT in a cookie using React Router's Cookie API, you can tell the middleware to look for the token in the cookie instead of the `Authorization` header.

```ts
import { createJWKAuthMiddleware } from "remix-utils/middleware/jwk-auth";
import { createCookie } from "react-router";

export const cookie = createCookie("jwt", {
	path: "/",
	sameSite: "lax",
	httpOnly: true,
	secure: process.env.NODE_ENV === "true",
});

export const [jwkAuthMiddleware, getJWTPayload] = createJWKAuthMiddleware({
	cookie,
});
```

Then use the middleware as usual, but now instead of looking for the token in the `Authorization` header it will look for it in the cookie.

```ts
import { jwkAuthMiddleware } from "~/middleware/jwk-auth";

export const middleware: Route.MiddlewareFunction[] = [jwkAuthMiddleware];
```

#### Honeypot Middleware

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/middleware-honeypot`.

> [!NOTE]
> This depends on `react` and `@sdxc/crypto`.

The Honeypot middleware allows you to add a honeypot mechanism to your routes, providing a simple yet effective way to protect public forms from spam bots.

To use the Honeypot middleware, first import and configure it:

```ts
import { createHoneypotMiddleware } from "remix-utils/middleware/honeypot";

export const [honeypotMiddleware, getHoneypotInputProps] = createHoneypotMiddleware({
	randomizeNameFieldName: false, // Randomize the honeypot field name
	nameFieldName: "name__confirm", // Default honeypot field name
	validFromFieldName: "from__confirm", // Optional timestamp field for validation
	encryptionSeed: undefined, // Unique seed for encryption (recommended for extra security)
	strict: false, // true to throw SpamError when honeypot fields are missing
	maxBodySize: 1024 * 1024, // reject form bodies larger than 1 MiB with 413

	onSpam(error) {
		// Handle SpamError here and return a Response
		return new Response("Spam detected", { status: 400 });
	},
});
```

`strict` defaults to `false`. The middleware then skips the honeypot check when a form submission omits the honeypot fields. Set `strict: true` to require those fields. A missing honeypot field throws a `SpamError`, which `onSpam` can turn into a response.

Add the `honeypotMiddleware` to the `middleware` array in the route where you want to enable spam protection, use it in your `app/root.tsx` file to apply it globally:

```ts
import { honeypotMiddleware } from "~/middleware/honeypot";

export const middleware: Route.MiddlewareFunction[] = [honeypotMiddleware];
```

Use the `getHoneypotInputProps` function in your root loader to retrieve the honeypot input properties:

```ts
import { getHoneypotInputProps } from "~/middleware/honeypot";

export async function loader({ request }: Route.LoaderArgs) {
	let honeypotInputProps = await getHoneypotInputProps();
	return json({ honeypotInputProps });
}
```

Wrap your application in the `HoneypotProvider` component to make the honeypot input properties available throughout your app:

```tsx
import { HoneypotProvider } from "remix-utils/honeypot/react";

export default function RootComponent() {
	return (
		<HoneypotProvider {...honeypotInputProps}>
			<Outlet />
		</HoneypotProvider>
	);
}
```

In any public form, include the `HoneypotInputs` component to add the honeypot fields:

```tsx
import { HoneypotInputs } from "remix-utils/honeypot/react";

function PublicForm() {
	return (
		<Form method="post">
			<HoneypotInputs label="Please leave this field blank" />
			<input type="text" name="name" placeholder="Your Name" />
			<input type="email" name="email" placeholder="Your Email" />
			<button type="submit">Submit</button>
		</Form>
	);
}
```

For requests with a body (e.g., POST, PUT, DELETE) and a content type of `application/x-www-form-urlencoded` or `multipart/form-data`, the middleware validates the honeypot fields. If the request passes the honeypot check, it proceeds to the action handler. If the honeypot check fails, the `onSpam` handler is invoked, allowing you to handle spam requests appropriately. Form bodies larger than `maxBodySize` (1 MiB by default) are rejected with a 413 Payload Too Large response.

In your action handlers, you can process the form data as usual, without worrying about spam checks—they are already handled by the middleware:

```ts
export async function action({ request }: Route.ActionArgs) {
	// If this code runs, the honeypot check passed
	let formData = await request.formData();
	let name = formData.get("name");
	let email = formData.get("email");
	// Process the form data
}
```

The honeypot middleware is designed to be lightweight and effective against basic spam bots. For advanced spam protection, consider combining this with other techniques like CAPTCHA or rate limiting.

#### Secure Headers Middleware

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/middleware-secure-headers`.

The secure headers middleware simplifies the setup of security headers. Inspired in part by the version from [Hono `secureHeaders` middleware](https://hono.dev/docs/middleware/builtin/secure-headers).

```ts
import { createSecureHeadersMiddleware } from "remix-utils/middleware/secure-headers";

export const [secureHeadersMiddleware] = createSecureHeadersMiddleware();
```

To use it, you need to add it to the `middleware` array in your `app/root.tsx` file.

```ts
import { secureHeadersMiddleware } from "~/middleware/secure-headers.server";
export const middleware: Route.MiddlewareFunction[] = [secureHeadersMiddleware];
```

Now, every response will have the security header responses.

The secure headers middleware middleware can be customized by passing an options object to the `createSecureHeadersMiddleware` function.

The options let's you configure the headers key values. [More info here](https://hono.dev/docs/middleware/builtin/secure-headers#supported-options).

##### CSP nonce

Put `NONCE` in a `contentSecurityPolicy` or `contentSecurityPolicyReportOnly` source list to allow scripts or styles with a per-request nonce. On each request the middleware generates a nonce, replaces every `NONCE` with `'nonce-<value>'` in the CSP header, and stores the raw value in the Router context.

The default nonce is 16 bytes from `crypto.getRandomValues`, encoded as base64. Every directive that includes `NONCE` during that request receives the same value, including both the enforcing and report-only policies.

```ts
import { createSecureHeadersMiddleware, NONCE } from "remix-utils/middleware/secure-headers";

export const [secureHeadersMiddleware, getSecureHeadersNonce] = createSecureHeadersMiddleware({
	contentSecurityPolicy: {
		defaultSrc: ["'self'"],
		scriptSrc: [NONCE, "'strict-dynamic'"],
		styleSrc: ["'self'", NONCE],
	},
});
```

Register `secureHeadersMiddleware` in `app/root.tsx` as shown above. Read the nonce in a loader and pass it through to the document.

```ts
import { getSecureHeadersNonce } from "~/middleware/secure-headers.server";

export async function loader({ context }: Route.LoaderArgs) {
	let nonce = getSecureHeadersNonce(context);
	return { nonce };
}
```

```tsx
export default function Root({ loaderData }: Route.ComponentProps) {
	return (
		<html>
			<head>
				<script nonce={loaderData.nonce} src="/app.js" />
			</head>
			<body>
				<Outlet />
			</body>
		</html>
	);
}
```

`getSecureHeadersNonce(context)` returns the raw nonce, which is the value of the HTML `nonce` attribute. Calling it throws when that request's policy did not include `NONCE`.

Pass `nonce` to generate the value yourself. The function runs once per request, and only when a directive includes `NONCE`. Return the raw value. The middleware wraps it as `'nonce-<value>'`.

```ts
export const [secureHeadersMiddleware, getSecureHeadersNonce] = createSecureHeadersMiddleware({
	nonce() {
		return crypto.randomUUID();
	},
	contentSecurityPolicy: {
		scriptSrc: [NONCE],
	},
});
```

#### CORS Middleware

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/middleware-cors`.

The CORS middleware simplifies the setup of CORS headers. Internally it uses the same [CORS](#cors) utils exported from `remix-utils/cors`.

To use it, first create a CORS middleware instance:

```ts
import { createCorsMiddleware } from "remix-utils/middleware/cors";

export const [corsMiddleware] = createCorsMiddleware();
```

Add the `corsMiddleware` to the `middleware` array in the route where you want to configure CORS, use it in your `app/root.tsx` file to apply it globally:

```ts
import { corsMiddleware } from "~/middleware/cors.server";

export const middleware: Route.MiddlewareFunction[] = [corsMiddleware];
```

Now, every request will have the CORS headers set.

You can customize the CORS middleware by passing an options object to the `createCorsMiddleware` function.

The options lets you configure the CORS headers, e.g. `origin`, `methods`, `allowedHeaders`, etc.

```ts
import { createCorsMiddleware } from "remix-utils/middleware/cors";

export const [corsMiddleware] = createCorsMiddleware({
	origin: "https://example.com",
	methods: ["GET", "POST"],
	allowedHeaders: ["Content-Type", "Authorization"],
	exposedHeaders: ["X-My-Custom-Header"],
	maxAge: 3600,
	credentials: true,
});
```

The [accepted `options`](#options) are the same as those accepted by the `cors` util.

#### CSRF Middleware

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/middleware-csrf`.

The CSRF middleware protects your application from Cross-Site Request Forgery attacks by validating that requests originate from trusted sources.

```ts
import { createCsrfMiddleware } from "remix-utils/middleware/csrf";

export const csrfMiddleware = createCsrfMiddleware();
```

To use it, you need to add it to the `middleware` array in your `app/root.tsx` file.

```ts
import { csrfMiddleware } from "~/middleware/csrf.server";
export const middleware: Route.MiddlewareFunction[] = [csrfMiddleware];
```

Now, every non-safe request will be validated against CSRF attacks.

> [!NOTE]
> If you add this middleware to the root route, it will apply to every route in your application. If your app has API routes that should accept cross-site requests (e.g., for webhooks or third-party integrations), you should move the CSRF middleware to a layout route that wraps only your UI routes, leaving API routes unprotected by CSRF validation.

The middleware uses the `Sec-Fetch-Site` header to determine request origin. Requests from `same-origin` or `same-site` are automatically allowed. For `cross-site` requests, you can specify trusted origins to allow.

The request origin is determined by checking (in order):

1. The `Origin` header
2. The `Referer` header
3. The `request.referrer` property

##### Allowing Cross-Site Requests

You can allow cross-site requests from specific origins using a string:

```ts
let csrfMiddleware = createCsrfMiddleware({
	origin: "https://trusted.com",
});
```

Or using a RegExp for pattern matching:

```ts
let csrfMiddleware = createCsrfMiddleware({
	origin: /\.trusted\.com$/,
});
```

Or using an array of strings and RegExps:

```ts
let csrfMiddleware = createCsrfMiddleware({
	origin: ["https://trusted1.com", "https://trusted2.com", /\.trusted\.com$/],
});
```

Or using a function for dynamic validation:

```ts
let csrfMiddleware = createCsrfMiddleware({
	origin: (origin, request, context) => origin === "https://trusted.com",
});
```

The function can also be async:

```ts
let csrfMiddleware = createCsrfMiddleware({
	origin: async (origin, request, context) => {
		return await checkOriginInDatabase(origin);
	},
});
```

##### Customizing Safe Methods

By default, the middleware skips CSRF validation for `GET`, `HEAD`, and `OPTIONS` requests. You can customize this:

```ts
let csrfMiddleware = createCsrfMiddleware({
	safeMethods: ["GET", "HEAD", "OPTIONS", "POST"],
});
```

##### Allowing Missing Origin

You can allow requests with missing or invalid origin headers:

```ts
let csrfMiddleware = createCsrfMiddleware({
	origin: "https://trusted.com",
	allowMissingOrigin: true,
});
```

> [!WARNING]
> Enabling `allowMissingOrigin` is high risk. When enabled, requests without a parseable origin (missing `Origin`/`Referer` headers, `Sec-Fetch-Site` header, or `Origin: null`) will bypass origin validation entirely. This can allow attackers to perform cross-site requests in environments that don't send origin headers. Only use this option when you're certain that clients without origin headers are within your trusted boundary, or pair it with an additional CSRF token mechanism.

##### Custom Untrusted Request Handler

You can provide a custom handler for requests that fail CSRF validation:

```ts
let csrfMiddleware = createCsrfMiddleware({
	onUntrustedRequest(request, context) {
		return new Response("Custom forbidden", { status: 418 });
	},
});
```

By default, untrusted requests will receive a 403 Forbidden response.

#### CSRF Token Middleware

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/middleware-csrf-token`.

> [!NOTE]
> This depends on `@sdxc/crypto`, `@sdxc/result`, and React Router.

The CSRF Token middleware protects your application from Cross-Site Request Forgery attacks using a token-based approach where a random token is stored in a cookie and must be included in form submissions.

```ts
import { createCsrfTokenMiddleware } from "remix-utils/middleware/csrf-token";
import { createCookie } from "react-router";

let cookie = createCookie("csrf", {
	path: "/",
	httpOnly: true,
	secure: process.env.NODE_ENV === "production",
	sameSite: "lax",
});

export const [csrfTokenMiddleware, getCsrfToken] = createCsrfTokenMiddleware({
	cookie,
});
```

To use it, add it to the `middleware` array in your `app/root.tsx` file:

```ts
import { csrfTokenMiddleware } from "~/middleware/csrf-token.server";
export const middleware: Route.MiddlewareFunction[] = [csrfTokenMiddleware];
```

Use the `getCsrfToken` function in your root loader to retrieve the token:

```ts
import { getCsrfToken } from "~/middleware/csrf-token.server";

export async function loader({ context }: Route.LoaderArgs) {
	let csrfToken = getCsrfToken(context);
	return { csrfToken };
}
```

You can use this with the `AuthenticityTokenProvider` and `AuthenticityTokenInput` components from `remix-utils/csrf/react`:

```tsx
import { AuthenticityTokenProvider } from "remix-utils/csrf/react";

export default function Root() {
	let { csrfToken } = useLoaderData<typeof loader>();
	return (
		<AuthenticityTokenProvider token={csrfToken}>
			<Outlet />
		</AuthenticityTokenProvider>
	);
}
```

Then in your forms:

```tsx
import { AuthenticityTokenInput } from "remix-utils/csrf/react";

function MyForm() {
	return (
		<Form method="post">
			<AuthenticityTokenInput />
		</Form>
	);
}
```

The middleware automatically validates the token on non-safe requests (POST, PUT, DELETE, PATCH) and rejects requests with invalid or missing tokens with a 403 Forbidden response. Form bodies larger than `maxBodySize` (1 MiB by default) are rejected with a 413 Payload Too Large response.

##### Configuration Options

You can customize the middleware:

```ts
let [csrfTokenMiddleware, getCsrfToken] = createCsrfTokenMiddleware({
	cookie,
	// The name of the form field containing the token (default: "csrf")
	formDataKey: "csrf",
	// A secret to sign the token for extra security
	secret: process.env.CSRF_SECRET,
	// Maximum form body size read during validation, defaults to 1 MiB
	maxBodySize: 1024 * 1024,
	// Custom handler for invalid tokens
	onInvalidToken(error, request, context) {
		return new Response("Invalid CSRF token", { status: 403 });
	},
});
```

##### Trusted Origins

You can allow cross-site requests from specific trusted origins to bypass token validation:

```ts
let [csrfTokenMiddleware, getCsrfToken] = createCsrfTokenMiddleware({
	cookie,
	origin: "https://trusted.com",
});
```

Or using a RegExp for pattern matching:

```ts
let [csrfTokenMiddleware, getCsrfToken] = createCsrfTokenMiddleware({
	cookie,
	origin: /\.trusted\.com$/,
});
```

Or using an array of strings and RegExps:

```ts
let [csrfTokenMiddleware, getCsrfToken] = createCsrfTokenMiddleware({
	cookie,
	origin: ["https://trusted1.com", "https://trusted2.com", /\.trusted\.com$/],
});
```

Or using a function for dynamic validation:

```ts
let [csrfTokenMiddleware, getCsrfToken] = createCsrfTokenMiddleware({
	cookie,
	origin: async (origin, request, context) => {
		return await checkOriginInDatabase(origin);
	},
});
```

> [!NOTE]
> If you add this middleware to the root route, it will apply to every route in your application. If your app has API routes that should accept cross-site requests (e.g., for webhooks), move the CSRF middleware to a layout route that wraps only your UI routes.

#### Rolling Cookie Middleware

> [!NOTE]
> Install using `bunx shadcn@latest add @remix-utils/middleware-rolling-cookie`.

> [!NOTE]
> This depends on `zod`, and React Router.

The rolling cookie middleware allows you to prolong the expiration of a cookie by updating the expiration date on every request.

First, create a rolling cookie middleware instance:

```ts
import { createRollingCookieMiddleware } from "remix-utils/middleware/rolling-cookie";

// This must be a Cookie or TypedCookie instance
import { cookie } from "~/cookies";

export const [rollingCookieMiddleware] = createRollingCookieMiddleware({
	cookie,
});
```

Then, add the `rollingCookieMiddleware` to the `middleware` array in your `app/root.tsx` file.

```ts
import { rollingCookieMiddleware } from "~/middleware/rolling-cookie.server";

export const middleware: Route.MiddlewareFunction[] = [rollingCookieMiddleware];
```

Now, every request will have the cookie updated with a new expiration date.

> [!NOTE]
> If you set the same cookie in your own loaders or actions, the middleware will detect this and do nothing, so you can use the middleware and set the cookie in your own code without worrying about it.

## Author

- [Sergio Xalambrí](https://sergiodxa.com)

## License

- MIT License
