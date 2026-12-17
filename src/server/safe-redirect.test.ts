import { describe, expect, test } from "bun:test";
import { safeRedirect } from "./safe-redirect.js";

let base = "https://app.example";

describe(safeRedirect, () => {
	test.each([
		"/home",
		"/home?foo=bar",
		"/home#foo",
		"/dashboard",
		"/search?q=a%20b&next=/home",
		"/docs#//not-a-host",
		"/login?redirectTo=https://evil.example",
		"/login?redirectTo=//evil.example",
		"/%09/foo",
		"/%0a/foo",
		"/%0A/foo",
		"/%0d/foo",
		"/%0D/foo",
		"/files/%09%0a%0d.txt",
		"/%5C/foo",
		"/%2F/foo",
		"/foo//bar",
		"/café",
	])("Is valid %s", (to) => {
		expect(safeRedirect(to)).toBe(to);
		expect(new URL(safeRedirect(to), base).origin).toBe(base);
	});

	test.each([
		"",
		" ",
		"foo",
		"foo/bar",
		"http://remix.utils",
		null,
		undefined,
		"mailto:remix@utils.com",
		"//remix.utils",
		"///evil.example",
		"////evil.example",
		"/\\evil.example/phish",
		"/\\/evil.example/phish",
		"\\\\evil.example",
		"https://evil.example",
		"/foo/../bar",
	])("is invalid %s", (to) => {
		expect(safeRedirect(to)).toBe("/");
	});

	test("uses default redirect", () => {
		expect(safeRedirect(null, "/login")).toBe("/login");
	});

	test("considers invalid /\\", () => {
		expect(safeRedirect("/\\", "/login")).toBe("/login");
	});

	test("trims surrounding whitespace without keeping control characters", () => {
		expect(safeRedirect("  /dashboard  ")).toBe("/dashboard");
		expect(safeRedirect("\t/dashboard")).toBe("/dashboard");
		expect(safeRedirect("/dashboard\n")).toBe("/dashboard");
		expect(safeRedirect("\r\n/dashboard\t")).toBe("/dashboard");
		expect(safeRedirect(" \t/dashboard\r\n")).toBe("/dashboard");
	});

	test.each([
		"/\t/evil.example/phish",
		"/\t\\evil.example/phish",
		"/\n/evil.example/phish",
		"/\n\\evil.example/phish",
		"/\r/evil.example/phish",
		"/\r\\evil.example/phish",
		"/\r\n/evil.example/phish",
		"/\t\n\r/evil.example/phish",
		"/\t\\/evil.example/phish",
		"/\\\t/evil.example/phish",
		"/\\\n/evil.example/phish",
		"/\\\r/evil.example/phish",
		" /\t/evil.example/phish",
		"\n/\t/evil.example/phish",
		"\r/\n/evil.example/phish",
		"\t//evil.example/phish",
		"\t/\\evil.example/phish",
	])("rejects tab, LF, and CR bypass %j", (to) => {
		expect(new URL(to, base).origin).toBe("https://evil.example");
		expect(safeRedirect(to)).toBe("/");
		expect(safeRedirect(to, "/login")).toBe("/login");
	});

	test.each([
		"/dash\tboard",
		"/.\t/evil.example",
		"/search?q=hello\tworld",
		"/docs#section\t2",
		"/foo\r\nSet-Cookie: session=stolen",
		"/foo\nLocation: https://evil.example",
		"/foo\rLocation: https://evil.example",
		"/\u0000/evil.example/phish",
		"/\u000b/evil.example/phish",
		"/\u000c/evil.example/phish",
		"/\u0001/evil.example/phish",
		"/\u007f/evil.example/phish",
		"/dashboard\u0000",
		"/dashboard\u007f",
		"\t/dashboard\t/extra",
	])("rejects other raw control characters %j", (to) => {
		expect(safeRedirect(to)).toBe("/");
		expect(safeRedirect(to, "/login")).toBe("/login");
	});

	test.each([
		"\u0000//evil.example/phish",
		"\u0001//evil.example/phish",
		"\u0001/\\evil.example/phish",
		" //evil.example/phish",
		" /\\evil.example/phish",
	])("rejects leading characters that collapse to an open redirect %j", (to) => {
		expect(new URL(to, base).origin).toBe("https://evil.example");
		expect(safeRedirect(to)).toBe("/");
		expect(safeRedirect(to, "/login")).toBe("/login");
	});

	test("rejects protocol-relative URLs that match the parser base host", () => {
		expect(safeRedirect("//safe-redirect.invalid/phish")).toBe("/");
		expect(safeRedirect("/\\safe-redirect.invalid/phish")).toBe("/");
	});

	test("does not throw when the redirect target is an invalid URL", () => {
		expect(() => safeRedirect("/\\evil.example%2f")).not.toThrow();
		expect(safeRedirect("/\\evil.example%2f")).toBe("/");
		expect(safeRedirect("/\\evil.example%00.app.example")).toBe("/");
		expect(safeRedirect("/\\\n#evil")).toBe("/");
	});
});
