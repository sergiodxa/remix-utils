/**
 * Internal helper for reading form request bodies with a hard size cap.
 *
 * `Request#formData()` buffers the whole body before returning, so a request
 * with no `Content-Length` (a `Transfer-Encoding: chunked` body) can grow the
 * process without bound. CSRF and Honeypot both parse form bodies before they
 * can reject a request, so they share this bounded reader.
 *
 * This module is not part of the public package API.
 */

/**
 * The maximum number of bytes of a form request body that CSRF and Honeypot
 * read before they give up. Form bodies that carry a CSRF token or honeypot
 * fields are small, so this is generous, and it stops a single request from
 * making the process read an unbounded amount of attacker-controlled data
 * into memory.
 */
export const DEFAULT_MAX_BODY_SIZE = 1024 * 1024;

/**
 * Thrown when a form request body exceeds the configured maximum size.
 */
export class BodyTooLargeError extends Error {
	override readonly name = "BodyTooLargeError";

	constructor() {
		super("Request body is too large.");
	}
}

/**
 * Resolve a caller-provided `maxBodySize` to a usable limit.
 * Invalid values fall back to {@link DEFAULT_MAX_BODY_SIZE} so a bad option
 * cannot disable the cap.
 */
export function resolveMaxBodySize(maxBodySize: number | undefined): number {
	if (maxBodySize === undefined) return DEFAULT_MAX_BODY_SIZE;
	if (!Number.isFinite(maxBodySize) || maxBodySize < 0) return DEFAULT_MAX_BODY_SIZE;
	return maxBodySize;
}

/**
 * Parse a request as `FormData` without buffering more than `maxBodySize`
 * bytes. The original request body is left unread so later handlers can still
 * consume it.
 */
export async function readFormData(
	request: Request,
	maxBodySize: number = DEFAULT_MAX_BODY_SIZE,
): Promise<FormData> {
	let limit = resolveMaxBodySize(maxBodySize);
	let clone = request.clone();

	let declaredLength = parseContentLength(clone.headers.get("content-length"));
	if (declaredLength !== null && declaredLength > limit) {
		throw new BodyTooLargeError();
	}

	if (clone.body === null) return await clone.formData();

	let contentType = clone.headers.get("content-type") ?? "";
	let bytes = await readBodyWithLimit(clone.body, limit);

	return await new Request(clone.url, {
		method: "POST",
		headers: contentType ? { "content-type": contentType } : undefined,
		body: bytes,
	}).formData();
}

/**
 * Parse a `Content-Length` header as a non-negative integer.
 * Invalid values are ignored so the streamed byte count remains the source of
 * truth.
 */
function parseContentLength(value: string | null): number | null {
	if (value === null) return null;
	let trimmed = value.trim();
	if (!/^\d+$/.test(trimmed)) return null;
	let length = Number(trimmed);
	if (!Number.isSafeInteger(length)) return null;
	return length;
}

/**
 * Read a request body stream into one buffer, giving up once more than `limit`
 * bytes have arrived.
 *
 * The stream is deliberately not cancelled on failure. Cancelling the cloned
 * request's body can tear down the underlying socket, which drops the
 * connection before the caller can turn the error into a `413` response.
 */
async function readBodyWithLimit(
	stream: ReadableStream<Uint8Array>,
	limit: number,
): Promise<Uint8Array<ArrayBuffer>> {
	let reader = stream.getReader();
	let chunks: Uint8Array[] = [];
	let received = 0;

	try {
		let result = await reader.read();
		while (result.done === false) {
			let chunk = result.value;
			received += chunk.byteLength;
			if (received > limit) {
				throw new BodyTooLargeError();
			}
			chunks.push(chunk);
			result = await reader.read();
		}
	} finally {
		reader.releaseLock();
	}

	let body = new Uint8Array(new ArrayBuffer(received));
	let offset = 0;
	for (let chunk of chunks) {
		body.set(chunk, offset);
		offset += chunk.byteLength;
	}

	return body;
}
