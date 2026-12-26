/**
 * > [!NOTE]
 * > Install using `bunx shadcn@latest add @remix-utils/honeypot-server` and `bunx shadcn@latest add @remix-utils/honeypot-react`.
 *
 * > [!NOTE]
 * > This depends on `react` and `@sdxc/crypto`.
 *
 * Honeypot is a simple technique to prevent spam bots from submitting forms. It works by adding a hidden field to the form that bots will fill, but humans won't.
 *
 * There's a pair of utils in Remix Utils to help you implement this.
 *
 * First, create a `honeypot.server.ts` where you will instantiate and configure your Honeypot.
 *
 * ```tsx
 * import { Honeypot } from "remix-utils/honeypot/server";
 *
 * // Create a new Honeypot instance, the values here are the defaults, you can
 * // customize them
 * export const honeypot = new Honeypot({
 * 	randomizeNameFieldName: false,
 * 	nameFieldName: "name__confirm",
 * 	validFromFieldName: "from__confirm", // null to disable it
 * 	encryptionSeed: undefined, // Ideally it should be unique even between processes
 * 	strict: false, // true to throw SpamError when honeypot fields are missing
 * 	maxBodySize: 1024 * 1024, // used by the honeypot middleware when reading form bodies
 * });
 * ```
 *
 * `strict` defaults to `false`. `honeypot.check` then skips validation when neither `nameFieldName` nor `validFromFieldName` is present in the `FormData`. That lets one action serve forms that do not render `HoneypotInputs`, such as forms behind a login. Set `strict: true` to require those fields. A missing honeypot field throws a `SpamError` with the message `"Missing honeypot input"`.
 *
 * Then, in your `app/root` loader, call `honeypot.getInputProps()` and return it.
 *
 * ```ts
 * // app/root.tsx
 * import { honeypot } from "~/honeypot.server";
 *
 * export async function loader() {
 * 	// more code here
 * 	return json({ honeypotInputProps: await honeypot.getInputProps() });
 * }
 * ```
 *
 * And in the `app/root` component render the `HoneypotProvider` component wrapping the rest of the UI.
 *
 * ```tsx
 * import { HoneypotProvider } from "remix-utils/honeypot/react";
 *
 * export default function Component() {
 * 	// more code here
 * 	return (
 * 		// some JSX
 * 		<HoneypotProvider {...honeypotInputProps}>
 * 			<Outlet />
 * 		</HoneypotProvider>
 * 		// end that JSX
 * 	);
 * }
 * ```
 *
 * Now, in every public form you want protect against spam (like a login form), render the `HoneypotInputs` component.
 *
 * ```tsx
 * import { HoneypotInputs } from "remix-utils/honeypot/react";
 *
 * function SomePublicForm() {
 * 	return (
 * 		<Form method="post">
 * 			<HoneypotInputs label="Please leave this field blank" />
 * 			{/* more inputs and some buttons * /}
 * 		</Form>
 * 	);
 * }
 * ```
 *
 * > [!NOTE]
 * > The label value above is the default one, use it to allow the label to be localized, or remove it if you don't want to change it.
 *
 * Finally, in the action the form submits to, you can call `honeypot.check`.
 *
 * ```ts
 * import { SpamError } from "remix-utils/honeypot/server";
 * import { honeypot } from "~/honeypot.server";
 *
 * export async function action({ request }) {
 * 	let formData = await request.formData();
 * 	try {
 * 		await honeypot.check(formData);
 * 	} catch (error) {
 * 		if (error instanceof SpamError) {
 * 			// handle spam requests here
 * 		}
 * 		// handle any other possible error here, e.g. re-throw since nothing else
 * 		// should be thrown
 * 	}
 * 	// the rest of your action
 * }
 * ```
 *
 * @author [Sergio Xalambrí](https://sergiodxa.com)
 * @module Server/Honeypot
 */
import { decrypt, encrypt, randomString } from "../common/crypto.js";
import { DEFAULT_MAX_BODY_SIZE } from "./read-form-data.js";

export { DEFAULT_MAX_BODY_SIZE };

export interface HoneypotInputProps {
	/**
	 * The name expected to be used by the honeypot input field.
	 */
	nameFieldName: string;
	/**
	 * The name expected to be used by the honeypot valid from input field.
	 */
	validFromFieldName: string | null;
	/**
	 * The encrypted value of the current timestamp.
	 */
	encryptedValidFrom: string;
}

export interface HoneypotConfig {
	/**
	 * Enable randomization of the name field name, this way the honeypot field
	 * name will be different for each request.
	 */
	randomizeNameFieldName?: boolean;
	/**
	 * The name of the field that will be used for the honeypot input.
	 */
	nameFieldName?: string;
	/**
	 * The name of the field that will be used for the honeypot valid from input.
	 */
	validFromFieldName?: string | null;
	/**
	 * The seed used for the encryption of the valid from timestamp.
	 */
	encryptionSeed?: string;
	/**
	 * When `true`, `check` throws a {@link SpamError} (`"Missing honeypot input"`)
	 * if the expected honeypot fields are missing from `FormData`.
	 *
	 * Defaults to `false`, where `check` skips validation when neither the name
	 * field nor the valid-from field is present.
	 */
	strict?: boolean;
	/**
	 * The maximum number of bytes the honeypot middleware reads from a form
	 * request body before it rejects the request with 413 Payload Too Large.
	 * Defaults to 1 MiB.
	 *
	 * `Honeypot#check` itself receives already-parsed `FormData`, so this limit
	 * applies when the middleware reads the request body.
	 */
	maxBodySize?: number;
}

/**
 * The error thrown when the Honeypot fails, meaning some automated bot filled
 * the form and the request is probably spam.
 */
export class SpamError extends Error {
	override readonly name = "SpamError";
}

const DEFAULT_NAME_FIELD_NAME = "name__confirm";
const DEFAULT_VALID_FROM_FIELD_NAME = "from__confirm";
const MIN_ENCRYPTED_VALUE_BYTES = 12 + 16;

/**
 * Module used to implement a Honeypot.
 * A Honeypot is a visually hidden input that is used to detect spam bots. This
 * field is expected to be left empty by users because they don't see it, but
 * bots will fill it falling in the honeypot trap.
 */
export class Honeypot {
	private generatedEncryptionSeed = this.randomValue();

	protected config: HoneypotConfig;

	constructor(config: HoneypotConfig = {}) {
		if (
			config.maxBodySize !== undefined &&
			(!Number.isFinite(config.maxBodySize) || config.maxBodySize < 0)
		) {
			throw new RangeError("maxBodySize must be a finite number greater than or equal to 0.");
		}
		this.config = config;
	}

	/**
	 * Get the HoneypotInputProps to be used in your forms.
	 * @param options The options for the input props.
	 * @param options.validFromTimestamp Since when the timestamp is valid.
	 * @returns The props to be used in the form.
	 */
	public async getInputProps({
		validFromTimestamp = Date.now(),
	} = {}): Promise<HoneypotInputProps> {
		return {
			nameFieldName: this.nameFieldName,
			validFromFieldName: this.validFromFieldName,
			encryptedValidFrom: await this.encrypt(validFromTimestamp.toString()),
		};
	}

	public async check(formData: FormData) {
		let nameFieldName = this.config.nameFieldName ?? DEFAULT_NAME_FIELD_NAME;
		if (this.config.randomizeNameFieldName) {
			let actualName = this.getRandomizedNameFieldName(nameFieldName, formData);
			if (actualName) nameFieldName = actualName;
		}

		if (!this.shouldCheckHoneypot(formData, nameFieldName)) return;

		if (!formData.has(nameFieldName)) {
			throw new SpamError("Missing honeypot input");
		}

		let honeypotValue = formData.get(nameFieldName);

		if (honeypotValue !== "") throw new SpamError("Honeypot input not empty");
		if (!this.validFromFieldName) return;

		let validFrom = formData.get(this.validFromFieldName);

		if (!validFrom) throw new SpamError("Missing honeypot valid from input");
		if (!this.isValidEncryptedValue(validFrom)) {
			throw new SpamError("Invalid honeypot valid from input");
		}

		let time: string;
		try {
			time = await this.decrypt(validFrom);
		} catch (error) {
			if (error instanceof DOMException && error.name === "OperationError") {
				throw new SpamError("Invalid honeypot valid from input");
			}
			throw error;
		}
		if (!time) throw new SpamError("Invalid honeypot valid from input");
		if (!this.isValidTimeStamp(Number(time))) {
			throw new SpamError("Invalid honeypot valid from input");
		}

		if (this.isFuture(Number(time))) {
			throw new SpamError("Honeypot valid from is in future");
		}
	}

	protected get nameFieldName() {
		let fieldName = this.config.nameFieldName ?? DEFAULT_NAME_FIELD_NAME;
		if (!this.config.randomizeNameFieldName) return fieldName;
		return `${fieldName}_${this.randomValue()}`;
	}

	protected get validFromFieldName() {
		if (this.config.validFromFieldName === undefined) {
			return DEFAULT_VALID_FROM_FIELD_NAME;
		}
		return this.config.validFromFieldName;
	}

	protected get encryptionSeed() {
		return this.config.encryptionSeed ?? this.generatedEncryptionSeed;
	}

	protected getRandomizedNameFieldName(
		nameFieldName: string,
		formData: FormData,
	): string | undefined {
		for (let key of formData.keys()) {
			if (!key.startsWith(nameFieldName)) continue;
			return key;
		}
	}

	protected shouldCheckHoneypot(formData: FormData, nameFieldName: string): boolean {
		if (this.config.strict) return true;
		return (
			formData.has(nameFieldName) ||
			Boolean(this.validFromFieldName && formData.has(this.validFromFieldName))
		);
	}

	protected randomValue() {
		return randomString();
	}

	protected encrypt(value: string) {
		return encrypt(value, this.encryptionSeed);
	}

	protected decrypt(value: string) {
		return decrypt(value, this.encryptionSeed);
	}

	protected isValidEncryptedValue(value: FormDataEntryValue): value is string {
		if (typeof value !== "string") return false;
		try {
			return atob(value).length >= MIN_ENCRYPTED_VALUE_BYTES;
		} catch {
			return false;
		}
	}

	protected isFuture(timestamp: number) {
		return timestamp > Date.now();
	}

	protected isValidTimeStamp(timestampp: number) {
		if (Number.isNaN(timestampp)) return false;
		if (timestampp <= 0) return false;
		if (timestampp >= Number.MAX_SAFE_INTEGER) return false;
		return true;
	}
}
