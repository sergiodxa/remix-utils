/**
 * > [!NOTE]
 * > Install using `bunx shadcn@latest add @remix-utils/read-form-data`.
 *
 * `readFormData` parses a request as `FormData` without buffering more than
 * `maxBodySize` bytes. `Request#formData()` buffers the whole body before
 * returning, so a request with no `Content-Length` (a `Transfer-Encoding:
 * chunked` body) can grow the process without bound.
 *
 * ```ts
 * import { BodyTooLargeError, readFormData } from "remix-utils/read-form-data";
 *
 * export async function action({ request }: Route.ActionArgs) {
 * 	try {
 * 		let formData = await readFormData(request.clone(), { maxBodySize: 1024 * 1024 });
 * 		// use formData, the original request body is still unread
 * 	} catch (error) {
 * 		if (error instanceof BodyTooLargeError) {
 * 			return new Response("Payload Too Large", { status: 413 });
 * 		}
 * 		throw error;
 * 	}
 * }
 * ```
 *
 * The default limit is 1 MiB. Pass `request.clone()` when later handlers still
 * need to read the original request body.
 *
 * @author [Sergio Xalambrí](https://sergiodxa.com)
 * @module Server/Read Form Data
 */

/**
 * The default maximum number of bytes `readFormData` reads from a form request
 * body before it gives up.
 */
export const DEFAULT_MAX_BODY_SIZE = 1024 * 1024;

/**
 * Options for {@link readFormData}.
 */
export interface ReadFormDataOptions {
	/**
	 * The maximum number of bytes to read from the request body.
	 * @default 1048576
	 */
	maxBodySize?: number;
}

/**
 * Thrown when a form request body exceeds the configured maximum size.
 */
export class BodyTooLargeError extends Error {
	override readonly name = "BodyTooLargeError";
	readonly maxBodySize: number;

	constructor(maxBodySize: number) {
		super("Request body is too large.");
		this.maxBodySize = maxBodySize;
	}
}

/**
 * Parse a request as `FormData` without buffering more than `maxBodySize`
 * bytes. This reads the request passed to it directly, so clone the request
 * first if later handlers still need the original body.
 *
 * If `request.signal` is already aborted, or aborts while the body is being
 * read, the returned promise rejects with `request.signal.reason`.
 *
 * @throws {RangeError} If `maxBodySize` is negative or not a finite number.
 * @throws {BodyTooLargeError} If the body is larger than `maxBodySize`.
 */
export async function readFormData(
	request: Request,
	options?: ReadFormDataOptions,
): Promise<FormData> {
	let maxBodySize = resolveMaxBodySize(options?.maxBodySize);
	request.signal.throwIfAborted();

	let declaredLength = parseContentLength(request.headers.get("content-length"));
	if (declaredLength !== null && declaredLength > maxBodySize) {
		throw new BodyTooLargeError(maxBodySize);
	}

	if (request.body === null) return await request.formData();

	let contentType = request.headers.get("content-type") ?? "";
	let bytes = await readBodyWithLimit(request.body, maxBodySize, request.signal);

	request.signal.throwIfAborted();

	return await new Request(request.url, {
		method: "POST",
		headers: contentType ? { "content-type": contentType } : undefined,
		body: bytes,
	}).formData();
}

/**
 * Resolve a caller-provided `maxBodySize` to a usable limit.
 * @throws {RangeError} If `maxBodySize` is negative or not a finite number.
 */
function resolveMaxBodySize(maxBodySize: number | undefined): number {
	if (maxBodySize === undefined) return DEFAULT_MAX_BODY_SIZE;
	if (!Number.isFinite(maxBodySize) || maxBodySize < 0) {
		throw new RangeError("maxBodySize must be a finite number greater than or equal to 0.");
	}
	return maxBodySize;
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
 * The stream is deliberately not cancelled on `BodyTooLargeError`. Cancelling
 * the request body can tear down the underlying socket, which drops the
 * connection before the caller can turn the error into a `413` response.
 */
async function readBodyWithLimit(
	stream: ReadableStream<Uint8Array>,
	limit: number,
	signal: AbortSignal,
): Promise<Uint8Array<ArrayBuffer>> {
	signal.throwIfAborted();

	let reader = stream.getReader();
	let chunks: Uint8Array[] = [];
	let received = 0;
	let onAbort: (() => void) | undefined;

	try {
		let abortPromise = new Promise<never>((_, reject) => {
			onAbort = () => {
				reject(signal.reason);
			};
			signal.addEventListener("abort", onAbort);
		});
		void abortPromise.catch(() => {});

		let result = await Promise.race([reader.read(), abortPromise]);
		while (result.done === false) {
			let chunk = result.value;
			received += chunk.byteLength;
			if (received > limit) {
				throw new BodyTooLargeError(limit);
			}
			chunks.push(chunk);
			result = await Promise.race([reader.read(), abortPromise]);
		}
	} finally {
		if (onAbort) signal.removeEventListener("abort", onAbort);
		try {
			reader.releaseLock();
		} catch {
			// A pending read can keep the lock until the stream settles.
		}
	}

	let body = new Uint8Array(new ArrayBuffer(received));
	let offset = 0;
	for (let chunk of chunks) {
		body.set(chunk, offset);
		offset += chunk.byteLength;
	}

	return body;
}
