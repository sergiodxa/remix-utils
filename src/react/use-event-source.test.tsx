import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { useState } from "react";
import { EventSourceProvider, type EventSourceMap, useEventSource } from "./use-event-source.js";

type RecordedInit = { withCredentials?: boolean } | undefined;

class FakeEventSource {
	static instances: FakeEventSource[] = [];

	url: string | URL;
	init: RecordedInit;
	closed = false;
	closeCalls = 0;
	listeners = new Map<string, Set<(event: { data: string }) => void>>();

	constructor(url: string | URL, init?: RecordedInit) {
		this.url = url;
		this.init = init;
		FakeEventSource.instances.push(this);
	}

	addEventListener(type: string, listener: (event: { data: string }) => void) {
		let listeners = this.listeners.get(type);
		if (!listeners) {
			listeners = new Set();
			this.listeners.set(type, listeners);
		}
		listeners.add(listener);
	}

	removeEventListener(type: string, listener: (event: { data: string }) => void) {
		this.listeners.get(type)?.delete(listener);
	}

	close() {
		this.closed = true;
		this.closeCalls += 1;
	}

	emit(type: string, data: string) {
		for (let listener of this.listeners.get(type) ?? []) listener({ data });
	}
}

function sourceAt(index: number) {
	let source = FakeEventSource.instances[index];
	if (!source) throw new Error(`Expected an EventSource at index ${index}`);
	return source;
}

function emit(source: FakeEventSource, type: string, data: string) {
	act(() => {
		source.emit(type, data);
	});
}

function SourceProbe({
	url,
	event,
	withCredentials,
	enabled,
}: {
	url: string | URL;
	event?: string;
	withCredentials?: boolean;
	enabled?: boolean;
}) {
	let data = useEventSource(url, { event, withCredentials, enabled });
	return <p>{data ?? ""}</p>;
}

let registeredBySuite = false;
let previousEventSource: typeof EventSource;

beforeAll(() => {
	if (!GlobalRegistrator.isRegistered) {
		GlobalRegistrator.register();
		registeredBySuite = true;
	}
});

beforeEach(() => {
	previousEventSource = globalThis.EventSource;
	FakeEventSource.instances = [];
	globalThis.EventSource = FakeEventSource as unknown as typeof EventSource;
});

afterEach(() => {
	cleanup();
	globalThis.EventSource = previousEventSource;
	FakeEventSource.instances = [];
});

afterAll(async () => {
	if (registeredBySuite) await GlobalRegistrator.unregister();
});

describe(useEventSource.name, () => {
	test("receives default message events", () => {
		let map: EventSourceMap = new Map();
		let view = render(
			<EventSourceProvider value={map}>
				<SourceProbe url="/sse" />
			</EventSourceProvider>,
		);

		let source = sourceAt(0);
		expect(FakeEventSource.instances).toHaveLength(1);
		expect(source.url).toBe("/sse");
		expect(typeof source.url).toBe("string");
		expect(source.init).toBeUndefined();
		expect(source.listeners.has("message")).toBe(true);
		expect(map.get("/sse::")?.count).toBe(1);

		emit(source, "message", "hello");
		expect(view.getByRole("paragraph").textContent).toBe("hello");
	});

	test("receives a custom event and ignores other event names", () => {
		let map: EventSourceMap = new Map();
		let view = render(
			<EventSourceProvider value={map}>
				<SourceProbe url="/sse" event="time" />
			</EventSourceProvider>,
		);

		let source = sourceAt(0);
		expect(source.listeners.has("time")).toBe(true);
		expect(source.listeners.has("message")).toBe(false);

		emit(source, "message", "ignored");
		expect(view.getByRole("paragraph").textContent).toBe("");

		emit(source, "time", "12:00");
		expect(view.getByRole("paragraph").textContent).toBe("12:00");
	});

	test("removes the subscribed event listener rather than a hardcoded message listener", () => {
		let map: EventSourceMap = new Map();

		function View({ showTime }: { showTime: boolean }) {
			return (
				<EventSourceProvider value={map}>
					<SourceProbe url="/sse" event="message" />
					{showTime ? <SourceProbe url="/sse" event="time" /> : null}
				</EventSourceProvider>
			);
		}

		let view = render(<View showTime />);
		let source = sourceAt(0);
		expect(FakeEventSource.instances).toHaveLength(1);
		expect(source.listeners.get("message")?.size).toBe(1);
		expect(source.listeners.get("time")?.size).toBe(1);
		expect(map.get("/sse::")?.count).toBe(2);

		emit(source, "time", "tick");
		expect(view.getAllByRole("paragraph")[1]?.textContent).toBe("tick");

		view.rerender(<View showTime={false} />);

		expect(source.closed).toBe(false);
		expect(source.listeners.get("message")?.size).toBe(1);
		expect(source.listeners.get("time")?.size ?? 0).toBe(0);
		expect(map.get("/sse::")?.count).toBe(1);

		emit(source, "time", "still-ticking");
		emit(source, "message", "hello");
		expect(view.getByRole("paragraph").textContent).toBe("hello");
	});

	test("passes withCredentials through and keeps those connections separate", () => {
		let map: EventSourceMap = new Map();

		function Credentials() {
			let omitted = useEventSource("https://example.com/sse");
			let included = useEventSource("https://example.com/sse", { withCredentials: true });
			let excluded = useEventSource("https://example.com/sse", { withCredentials: false });
			return (
				<ul>
					<li>{omitted ?? ""}</li>
					<li>{included ?? ""}</li>
					<li>{excluded ?? ""}</li>
				</ul>
			);
		}

		let view = render(
			<EventSourceProvider value={map}>
				<Credentials />
			</EventSourceProvider>,
		);

		expect(FakeEventSource.instances).toHaveLength(3);
		expect(sourceAt(0).init).toBeUndefined();
		expect(sourceAt(1).init).toEqual({ withCredentials: true });
		expect(sourceAt(2).init).toEqual({ withCredentials: false });
		expect(sourceAt(0).url).toBe("https://example.com/sse");
		expect([...map.keys()]).toEqual([
			"https://example.com/sse::",
			"https://example.com/sse::true",
			"https://example.com/sse::false",
		]);
		expect(map.get("https://example.com/sse::")?.count).toBe(1);
		expect(map.get("https://example.com/sse::true")?.count).toBe(1);
		expect(map.get("https://example.com/sse::false")?.count).toBe(1);

		emit(sourceAt(1), "message", "cookies");
		let items = view.getAllByRole("listitem");
		expect(items[0]?.textContent).toBe("");
		expect(items[1]?.textContent).toBe("cookies");
		expect(items[2]?.textContent).toBe("");

		emit(sourceAt(0), "message", "anonymous");
		emit(sourceAt(2), "message", "explicit");
		items = view.getAllByRole("listitem");
		expect(items[0]?.textContent).toBe("anonymous");
		expect(items[1]?.textContent).toBe("cookies");
		expect(items[2]?.textContent).toBe("explicit");
	});

	test("does not reconnect or reset data when the same string URL is rendered again", () => {
		let map: EventSourceMap = new Map();

		function Harness() {
			let [nonce, setNonce] = useState(0);
			return (
				<EventSourceProvider value={map}>
					<button type="button" onClick={() => setNonce((value) => value + 1)}>
						refresh {nonce}
					</button>
					<SourceProbe url="/events" withCredentials={false} />
				</EventSourceProvider>
			);
		}

		let view = render(<Harness />);
		let source = sourceAt(0);
		emit(source, "message", "keep-me");
		expect(view.getByRole("paragraph").textContent).toBe("keep-me");

		fireEvent.click(view.getByRole("button"));
		fireEvent.click(view.getByRole("button"));

		expect(FakeEventSource.instances).toHaveLength(1);
		expect(source.closed).toBe(false);
		expect(source.closeCalls).toBe(0);
		expect(view.getByRole("paragraph").textContent).toBe("keep-me");
		expect(map.get("/events::false")?.count).toBe(1);
		expect(map.get("/events::false")?.source).toBe(source as unknown as EventSource);
	});

	test("does not reconnect or reset data when a new URL has the same href", () => {
		let map: EventSourceMap = new Map();

		function Harness() {
			let [nonce, setNonce] = useState(0);
			return (
				<EventSourceProvider value={map}>
					<button type="button" onClick={() => setNonce((value) => value + 1)}>
						refresh {nonce}
					</button>
					<SourceProbe url={new URL("https://example.com/sse")} withCredentials />
				</EventSourceProvider>
			);
		}

		let view = render(<Harness />);
		let source = sourceAt(0);
		expect(source.url).toBe("https://example.com/sse");
		expect(source.init).toEqual({ withCredentials: true });
		emit(source, "message", "keep-me");
		expect(view.getByRole("paragraph").textContent).toBe("keep-me");

		fireEvent.click(view.getByRole("button"));
		fireEvent.click(view.getByRole("button"));

		expect(FakeEventSource.instances).toHaveLength(1);
		expect(source.closed).toBe(false);
		expect(source.closeCalls).toBe(0);
		expect(view.getByRole("paragraph").textContent).toBe("keep-me");
		expect(map.get("https://example.com/sse::true")?.count).toBe(1);
		expect(map.get("https://example.com/sse::true")?.source).toBe(source as unknown as EventSource);
	});

	test("shares one connection between a string and a URL with the same href", () => {
		let map: EventSourceMap = new Map();
		let view = render(
			<EventSourceProvider value={map}>
				<SourceProbe url="https://example.com/sse" />
				<SourceProbe url={new URL("https://example.com/sse")} />
			</EventSourceProvider>,
		);

		expect(FakeEventSource.instances).toHaveLength(1);
		expect(sourceAt(0).closed).toBe(false);
		expect(map.get("https://example.com/sse::")?.count).toBe(2);

		emit(sourceAt(0), "message", "shared");
		for (let paragraph of view.getAllByRole("paragraph")) {
			expect(paragraph.textContent).toBe("shared");
		}
	});

	test("reconnects and resets data when the URL changes", () => {
		let map: EventSourceMap = new Map();

		function View({ url }: { url: string }) {
			return (
				<EventSourceProvider value={map}>
					<SourceProbe url={url} />
				</EventSourceProvider>
			);
		}

		let view = render(<View url="/a" />);
		let first = sourceAt(0);
		emit(first, "message", "first");
		expect(view.getByRole("paragraph").textContent).toBe("first");

		view.rerender(<View url="/b" />);

		expect(first.closed).toBe(true);
		expect(first.closeCalls).toBe(1);
		expect(map.has("/a::")).toBe(false);
		expect(view.getByRole("paragraph").textContent).toBe("");

		let second = sourceAt(1);
		expect(second.url).toBe("/b");
		expect(second.closed).toBe(false);
		expect(map.get("/b::")?.count).toBe(1);
		emit(second, "message", "second");
		expect(view.getByRole("paragraph").textContent).toBe("second");
	});

	test("stays disconnected while disabled and closes the connection when disabled", () => {
		let map: EventSourceMap = new Map();

		function View({ enabled }: { enabled: boolean }) {
			return (
				<EventSourceProvider value={map}>
					<SourceProbe url="/sse" enabled={enabled} />
				</EventSourceProvider>
			);
		}

		let view = render(<View enabled={false} />);
		expect(FakeEventSource.instances).toHaveLength(0);
		expect(map.size).toBe(0);
		expect(view.getByRole("paragraph").textContent).toBe("");

		view.rerender(<View enabled />);
		let source = sourceAt(0);
		expect(source.closed).toBe(false);
		expect(map.get("/sse::")?.count).toBe(1);
		emit(source, "message", "live");
		expect(view.getByRole("paragraph").textContent).toBe("live");

		view.rerender(<View enabled={false} />);
		expect(source.closed).toBe(true);
		expect(source.closeCalls).toBe(1);
		expect(map.size).toBe(0);
		expect(FakeEventSource.instances).toHaveLength(1);
		emit(source, "message", "after-close");
		expect(view.getByRole("paragraph").textContent).toBe("live");

		view.rerender(<View enabled />);
		let reopened = sourceAt(1);
		expect(reopened).not.toBe(source);
		expect(reopened.closed).toBe(false);
		expect(map.get("/sse::")?.source).toBe(reopened as unknown as EventSource);
	});

	test("closes the shared connection only after the last subscriber unmounts", () => {
		let map: EventSourceMap = new Map();

		function View({ count }: { count: number }) {
			return (
				<EventSourceProvider value={map}>
					{Array.from({ length: count }, (_, index) => (
						<SourceProbe key={index} url="/sse" />
					))}
				</EventSourceProvider>
			);
		}

		let view = render(<View count={2} />);
		let source = sourceAt(0);
		expect(FakeEventSource.instances).toHaveLength(1);
		expect(map.get("/sse::")?.count).toBe(2);
		expect(source.listeners.get("message")?.size).toBe(2);

		emit(source, "message", "shared");
		expect(view.getAllByRole("paragraph")).toHaveLength(2);
		for (let paragraph of view.getAllByRole("paragraph")) {
			expect(paragraph.textContent).toBe("shared");
		}

		view.rerender(<View count={1} />);
		expect(source.closed).toBe(false);
		expect(source.closeCalls).toBe(0);
		expect(map.get("/sse::")?.count).toBe(1);
		expect(source.listeners.get("message")?.size).toBe(1);
		expect(view.getByRole("paragraph").textContent).toBe("shared");

		view.rerender(<View count={0} />);
		expect(source.closed).toBe(true);
		expect(source.closeCalls).toBe(1);
		expect(map.size).toBe(0);
		expect(view.queryByRole("paragraph")).toBeNull();

		view.unmount();
		expect(source.closeCalls).toBe(1);
	});
});
