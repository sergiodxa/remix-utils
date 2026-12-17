import { afterAll, afterEach, beforeAll, describe, expect, mock, spyOn, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { type ReactElement, useRef, useState } from "react";
import {
	type NavigateOptions,
	Outlet,
	RouterProvider,
	createMemoryRouter,
	createRoutesStub,
} from "react-router";
import { PrefetchPageAnchors, useDelegatedAnchors } from "./use-delegated-anchors.js";

const navigate = mock();

describe("useDelegatedAnchors navigate options", () => {
	beforeAll(() => {
		GlobalRegistrator.register({ url: "http://localhost:3000/" });
	});

	afterEach(() => {
		cleanup();
	});

	afterAll(async () => {
		await GlobalRegistrator.unregister();
	});

	test("forwards { viewTransition: true } to navigate()", () => {
		let { navigate: navigateSpy, getByRole } = renderDelegatedAnchors({ viewTransition: true });

		fireEvent.click(getByRole("link", { name: "Some link" }));

		expect(navigateSpy).toHaveBeenCalledTimes(1);
		expect(navigateSpy).toHaveBeenCalledWith(
			{ pathname: "/link", search: "?query=string", hash: "#hash" },
			expect.objectContaining({ viewTransition: true }),
		);
	});

	test("forwards replace and preventScrollReset to navigate()", () => {
		let { navigate: navigateSpy, getByRole } = renderDelegatedAnchors({
			replace: true,
			preventScrollReset: true,
		});

		fireEvent.click(getByRole("link", { name: "Some link" }));

		expect(navigateSpy).toHaveBeenCalledWith(
			{ pathname: "/link", search: "?query=string", hash: "#hash" },
			expect.objectContaining({ replace: true, preventScrollReset: true }),
		);
	});

	test("omits navigate options when none are passed", () => {
		let { navigate: navigateSpy, getByRole } = renderDelegatedAnchors();

		fireEvent.click(getByRole("link", { name: "Some link" }));

		expect(navigateSpy).toHaveBeenCalledTimes(1);
		let options = navigateSpy.mock.calls[0]?.[1];
		expect(options).not.toHaveProperty("viewTransition");
		expect(options).not.toHaveProperty("replace");
		expect(options).not.toHaveProperty("preventScrollReset");
	});

	test("reads the latest options without re-subscribing the click listener", () => {
		let { navigate: navigateSpy, getByRole, container } = renderRouter(<LatestOptions />);
		let node = container.querySelector("div");
		if (!node) throw new Error("Missing delegated anchors node");
		let addEventListener = spyOn(node, "addEventListener");

		fireEvent.click(getByRole("button", { name: "Update" }));

		expect(addEventListener).not.toHaveBeenCalled();

		fireEvent.click(getByRole("link", { name: "Some link" }));

		expect(navigateSpy).toHaveBeenCalledWith(
			{ pathname: "/link", search: "", hash: "" },
			expect.objectContaining({ replace: true }),
		);
		expect(navigateSpy.mock.calls[0]?.[1]).not.toHaveProperty("viewTransition");
	});

	test("forwards options from PrefetchPageAnchors to navigate()", () => {
		let { navigate: navigateSpy, getByRole } = renderRouter(
			<PrefetchPageAnchors options={{ viewTransition: true, replace: true }}>
				<a href="/link?query=string#hash">Some link</a>
			</PrefetchPageAnchors>,
		);

		fireEvent.click(getByRole("link", { name: "Some link" }));

		expect(navigateSpy).toHaveBeenCalledWith(
			{ pathname: "/link", search: "?query=string", hash: "#hash" },
			expect.objectContaining({ viewTransition: true, replace: true }),
		);
	});
});

function renderDelegatedAnchors(options?: NavigateOptions) {
	return renderRouter(<DelegatedAnchors options={options} href="/link?query=string#hash" />);
}

function renderRouter(ui: ReactElement) {
	let router = createMemoryRouter(
		[
			{ path: "/", Component: () => ui },
			{ path: "/link", Component: () => <h1>Destination</h1> },
		],
		{ initialEntries: ["/"] },
	);
	let navigateSpy = spyOn(router, "navigate").mockResolvedValue(undefined);
	let view = render(<RouterProvider router={router} />);
	return { navigate: navigateSpy, router, ...view };
}

function DelegatedAnchors({ options, href }: { options?: NavigateOptions; href: string }) {
	let ref = useRef<HTMLDivElement>(null);
	useDelegatedAnchors(ref, options);
	return (
		<div ref={ref}>
			<a href={href}>Some link</a>
		</div>
	);
}

function LatestOptions() {
	let ref = useRef<HTMLDivElement>(null);
	let [options, setOptions] = useState<NavigateOptions>({ viewTransition: true });
	useDelegatedAnchors(ref, options);
	return (
		<div ref={ref}>
			<button type="button" onClick={() => setOptions({ replace: true })}>
				Update
			</button>
			<a href="/link">Some link</a>
		</div>
	);
}

// biome-ignore lint/suspicious/noSkippedTests: Test pass with happy-dom but using it globally breaks other tests, so we skip it for now
describe.skip(PrefetchPageAnchors.name, () => {
	// This test is not really testing anything useful
	test("treats child anchors as links", async () => {
		let user = userEvent.setup();

		let Stub = createRoutesStub([
			{
				id: "root",
				Component: Outlet,
				children: [
					{
						id: "index",
						index: true,
						Component() {
							return (
								<PrefetchPageAnchors>
									<a href="/link">Some link</a>
								</PrefetchPageAnchors>
							);
						},
					},
				],
			},
		]);

		render(<Stub hydrationData={{ loaderData: {} }} />);

		await user.click(screen.getByRole("link", { name: "Some link" }));
	});

	// biome-ignore lint/suspicious/noSkippedTests: Fix later
	test.skip("handles query string and hash", () => {
		render(
			<PrefetchPageAnchors>
				<a href="/link?query=string#hash">Some link</a>
			</PrefetchPageAnchors>,
		);

		fireEvent.click(screen.getByText("Some link"));

		expect(navigate).toHaveBeenCalledWith({
			hash: "#hash",
			pathname: "/link",
			search: "?query=string",
		});
	});

	// biome-ignore lint/suspicious/noSkippedTests: Fix later
	test.skip("handles children inside anchor", () => {
		render(
			<PrefetchPageAnchors>
				<a href="/link">
					<span>
						<span>Some link</span>
					</span>
				</a>
			</PrefetchPageAnchors>,
		);

		fireEvent.click(screen.getByText("Some link"));

		expect(navigate).toHaveBeenCalledWith({
			hash: "",
			pathname: "/link",
			search: "",
		});
	});

	// biome-ignore lint/suspicious/noSkippedTests: Fix later
	test.skip("ignores non-anchors", () => {
		render(
			<PrefetchPageAnchors>
				<div>Not a link</div>
			</PrefetchPageAnchors>,
		);

		fireEvent.click(screen.getByText("Not a link"));

		expect(navigate).not.toHaveBeenCalled();
	});

	// biome-ignore lint/suspicious/noSkippedTests: Fix later
	test.skip("ignores external links", () => {
		render(
			<PrefetchPageAnchors>
				<a href="https://example.com">A link</a>
			</PrefetchPageAnchors>,
		);

		fireEvent.click(screen.getByText("A link"));

		expect(navigate).not.toHaveBeenCalled();
	});

	// biome-ignore lint/suspicious/noSkippedTests: Fix later
	test.skip("ignores internal download links", () => {
		render(
			<PrefetchPageAnchors>
				<a href="/download" download>
					A link
				</a>
			</PrefetchPageAnchors>,
		);

		fireEvent.click(screen.getByText("A link"));

		expect(navigate).not.toHaveBeenCalled();
	});

	// biome-ignore lint/suspicious/noSkippedTests: Fix later
	test.skip("ignore clicks with modifiers and right clicks", () => {
		render(
			<PrefetchPageAnchors>
				<a href="/link">A link</a>
			</PrefetchPageAnchors>,
		);

		fireEvent.click(screen.getByText("A link"), {
			ctrlKey: true,
		});
		fireEvent.click(screen.getByText("A link"), {
			metaKey: true,
		});
		fireEvent.click(screen.getByText("A link"), {
			shiftKey: true,
		});
		fireEvent.click(screen.getByText("A link"), {
			button: 1,
		});

		expect(navigate).not.toHaveBeenCalled();
	});

	// biome-ignore lint/suspicious/noSkippedTests: Fix later
	test.skip("ignores links with target=_blank", () => {
		render(
			<PrefetchPageAnchors>
				<a href="/link" target="_blank" rel="noreferrer">
					A link
				</a>
			</PrefetchPageAnchors>,
		);

		fireEvent.click(screen.getByText("A link"));

		expect(navigate).not.toHaveBeenCalled();
	});

	// biome-ignore lint/suspicious/noSkippedTests: Fix later
	describe.skip("nested configuration checks", () => {
		const mockedConsoleError = mock();

		beforeAll(() => {
			spyOn(console, "error").mockImplementation(mockedConsoleError);
		});

		afterAll(() => {
			spyOn(console, "error").mockRestore();
		});

		const nested = (
			<PrefetchPageAnchors>
				<PrefetchPageAnchors>
					<a href="/link">A link</a>
				</PrefetchPageAnchors>
			</PrefetchPageAnchors>
		);

		test("only calls navigate once", () => {
			render(nested);
			fireEvent.click(screen.getByText("A link"));

			expect(navigate).toHaveBeenCalledTimes(1);
			expect(navigate).toHaveBeenCalledWith({
				hash: "",
				pathname: "/link",
				search: "",
			});
		});
	});
});

describe(useDelegatedAnchors.name, () => {
	beforeAll(() => {
		GlobalRegistrator.register({
			url: "http://localhost:3000/",
			settings: {
				navigation: { disableMainFrameNavigation: true },
			},
		});
	});

	afterEach(() => {
		cleanup();
	});

	afterAll(async () => {
		await GlobalRegistrator.unregister();
	});

	test("intercepts a same-host anchor and navigates on the client", async () => {
		let view = renderDelegated(`<a href="/page">Page</a>`);

		let event = await click(await view.findByRole("link", { name: "Page" }));

		expect(event.defaultPrevented).toBe(true);
		expect(await view.findByText("Destination page")).toBeTruthy();
	});

	test("does not intercept an anchor with data-no-delegate", async () => {
		let view = renderDelegated(
			`<a href="/page">Page</a><a href="/resource" data-no-delegate>Resource</a>`,
		);

		let resource = await view.findByRole("link", { name: "Resource" });
		let event = await click(resource);

		expect(event.defaultPrevented).toBe(false);
		expect(view.queryByText("Resource route")).toBeNull();
		expect(view.getByRole("link", { name: "Page" })).toBeTruthy();

		await click(view.getByRole("link", { name: "Page" }));

		expect(await view.findByText("Destination page")).toBeTruthy();
	});

	test("does not intercept a click inside an anchor with data-no-delegate", async () => {
		let view = renderDelegated(`<a href="/resource" data-no-delegate><span>Resource</span></a>`);

		let event = await click(await view.findByText("Resource"));

		expect(event.defaultPrevented).toBe(false);
		expect(view.queryByText("Resource route")).toBeNull();
		expect(view.getByText("Resource")).toBeTruthy();
	});
});

function DelegatedContent({ html }: { html: string }) {
	let ref = useRef<HTMLDivElement>(null);
	useDelegatedAnchors(ref);
	return <div ref={ref} dangerouslySetInnerHTML={{ __html: html }} />;
}

function renderDelegated(html: string) {
	let Stub = createRoutesStub([
		{
			path: "/",
			Component() {
				return <DelegatedContent html={html} />;
			},
		},
		{
			path: "/page",
			Component() {
				return <p>Destination page</p>;
			},
		},
		{
			path: "/resource",
			Component() {
				return <p>Resource route</p>;
			},
		},
	]);

	return render(<Stub initialEntries={["/"]} />);
}

async function click(element: Element) {
	let event = new MouseEvent("click", {
		bubbles: true,
		cancelable: true,
		button: 0,
	});
	await act(async () => {
		element.dispatchEvent(event);
	});
	return event;
}
