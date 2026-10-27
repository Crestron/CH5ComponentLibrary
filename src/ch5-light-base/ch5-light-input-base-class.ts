import { Ch5LightBaseClass } from "./ch5-light-base-class";
import { ICh5LightPropertySettings } from "./ch5-light-properties";

/** Feedback modes, in the same order as `Ch5CommonInput.FEEDBACKMODES` (default first). */
export type TCh5LightFeedbackMode = 'direct' | 'submit';

/**
 * Lightweight counterpart of `Ch5CommonInput` for the "light" family: the layer a
 * light component extends when it must participate in a `<ch5-form>`.
 *
 * `ch5-form` drives its inputs **structurally**, not by type — it collects them with
 * `querySelectorAll("[feedbackmode='submit']")` and then calls `submit()`, `reset()`,
 * `getDirty()` and `getValid()`. This class implements exactly that contract plus the
 * dirty/clean lifecycle behind it, WITHOUT any of `Ch5CommonInput`'s heavy baggage
 * (`Ch5Common`, `HtmlCallback`, `MutationObserver`, attribute reflection).
 *
 * What it provides:
 *  - `feedbackMode` (`direct` | `submit`) — in `direct` a user change publishes its
 *    send signal immediately; in `submit` the change is held locally until a form
 *    calls {@link submit}. Stored in the SHARED `_ch5Properties` store (no extra
 *    per-instance field) and, unlike `Ch5CommonInput`, never reflected back to the
 *    DOM so `ch5-form`'s `[feedbackmode='submit']` selector keeps matching the
 *    author's own attribute.
 *  - The two-value model — `_cleanValue` (last value confirmed by control-system
 *    feedback) vs `_dirtyValue` (what the user currently sees) — together with
 *    `signalValueSyncTimeout` and the revert timer ({@link armValueSyncTimer} /
 *    the abstract {@link valueSync}), so an unconfirmed local change snaps back.
 *  - The dirty/clean state machine: `_dirty` / `_clean` / `_submitted`,
 *    {@link setDirty} / {@link setClean} / {@link getDirty} / {@link getValid}, the
 *    bubbling `dirty` / `clean` events and their inline `ondirty` / `onclean`
 *    handlers. Both events are fired ONLY in `submit` mode, matching `ch5-toggle`.
 *  - Focusability: an interactive input must be reachable by keyboard, so the host
 *    gets `tabindex="0"` at connect and loses it while disabled (see
 *    {@link updateFocusability}). This is the one place the light family observes
 *    `disabled`, because focusability cannot be expressed in CSS; the attribute is
 *    still never written by JS and remains CSS-styled.
 *
 * Deliberately NOT ported from `Ch5CommonInput`: `required` / `_elInput` (text-input
 * only), `setValue`, and value storage — each concrete component already owns its own
 * typed `value` property in the light property store.
 *
 * Derived components must:
 *  - spread {@link LIGHT_INPUT_OBSERVED_ATTRIBUTES} (it already includes the base
 *    class list) into their static `observedAttributes`;
 *  - call `super.connectedCallback()` / `super.disconnectedCallback()` /
 *    `super.attributeChangedCallback(...)` exactly as they do for `Ch5LightBaseClass`;
 *  - implement {@link submit}, {@link reset}, {@link getValue} and {@link valueSync}.
 */
export abstract class Ch5LightInputBaseClass extends Ch5LightBaseClass {

	//#region Constants

	/** Valid `feedbackmode` values, in the same order as `Ch5CommonInput` (default first). */
	public static readonly FEEDBACK_MODES: readonly TCh5LightFeedbackMode[] = ['direct', 'submit'];

	/** Matches `Ch5CommonInput._signalValueSyncTimeout`, which legacy inputs inherit. */
	public static readonly DEFAULT_VALUE_SYNC_TIMEOUT = 1500;

	/**
	 * Property settings for the shared `_ch5Properties` store. STATIC so the array
	 * is built once per class, not per instance (avoids N allocations at scale).
	 * Neither property is a signal, so nothing here reaches the signal registry.
	 */
	private static readonly LIGHT_INPUT_PROPERTY_SETTINGS: ICh5LightPropertySettings[] = [
		{
			name: 'feedbackMode',
			default: Ch5LightInputBaseClass.FEEDBACK_MODES[0],
			type: 'enum',
			enumeratedValues: [...Ch5LightInputBaseClass.FEEDBACK_MODES],
			valueOnAttributeEmpty: Ch5LightInputBaseClass.FEEDBACK_MODES[0]
		},
		{
			name: 'signalValueSyncTimeout',
			default: Ch5LightInputBaseClass.DEFAULT_VALUE_SYNC_TIMEOUT,
			type: 'number'
		}
	];

	/**
	 * Attributes handled by this class AND by `Ch5LightBaseClass`. A derived input
	 * spreads only this list (not the base one) into its `observedAttributes`.
	 * Auto-generated from LIGHT_INPUT_PROPERTY_SETTINGS - single source of truth.
	 */
	public static readonly LIGHT_INPUT_OBSERVED_ATTRIBUTES: string[] = [
		...Ch5LightBaseClass.LIGHT_BASE_OBSERVED_ATTRIBUTES,
		...Ch5LightInputBaseClass.LIGHT_INPUT_PROPERTY_SETTINGS.map(
			setting => setting.name.replace(/([A-Z])/g, match => match.toLowerCase()).toLowerCase()
		),
		// Not a stored property and never written by JS - observed only so focusability
		// can follow the author's `disabled` (CSS cannot remove `tabindex`).
		'disabled'
	];

	//#endregion

	//#region Variables

	/** `true` while the displayed value differs from the last confirmed one. */
	protected _dirty = false;

	/** `true` while the displayed value matches the last confirmed one. */
	protected _clean = true;

	/** `true` between a form `submit()` and the confirming feedback (or the revert). */
	protected _submitted = false;

	/** Last value confirmed by control-system feedback. */
	protected _cleanValue: boolean | string | number = '';

	/** Value the user currently sees (optimistic until feedback confirms it). */
	protected _dirtyValue: boolean | string | number = '';

	// Cached timeout callback, allocated ONCE per instance (never inline at the
	// setTimeout call site, which would allocate a closure on every arm).
	private _valueSyncTimer: number | null = null;
	private readonly _onValueSyncTimeout = () => this.valueSync();

	/** `true` when the `tabindex` on the host was set by us (and may be removed by us). */
	private _ownsTabIndex = false;

	//#endregion

	//#region Getters and Setters

	/**
	 * `direct` (default) publishes a user change immediately; `submit` holds it until
	 * a `<ch5-form>` calls {@link submit}. Invalid values fall back to `direct`.
	 * Never reflected to the DOM - the author's attribute stays authoritative for
	 * `ch5-form`'s `[feedbackmode='submit']` selector.
	 */
	public set feedbackMode(value: TCh5LightFeedbackMode) {
		this._ch5Properties.set<string>('feedbackMode', Ch5LightInputBaseClass.toFeedbackMode(value));
	}
	public get feedbackMode(): TCh5LightFeedbackMode {
		return this._ch5Properties.get<string>('feedbackMode') as TCh5LightFeedbackMode;
	}

	/**
	 * Milliseconds a locally-changed value is held before reverting to the last
	 * feedback-confirmed value. Legacy inputs inherit this from `Ch5CommonInput`.
	 */
	public set signalValueSyncTimeout(value: number) {
		const timeout = Number(value);
		this._ch5Properties.set<number>(
			'signalValueSyncTimeout',
			isNaN(timeout) ? Ch5LightInputBaseClass.DEFAULT_VALUE_SYNC_TIMEOUT : timeout
		);
	}
	public get signalValueSyncTimeout(): number {
		return this._ch5Properties.get<number>('signalValueSyncTimeout');
	}

	public set cleanValue(value: boolean | string | number) {
		this._cleanValue = value;
	}
	public get cleanValue(): boolean | string | number {
		return this._cleanValue;
	}

	public set dirtyValue(value: boolean | string | number) {
		this._dirtyValue = value;
	}
	public get dirtyValue(): boolean | string | number {
		return this._dirtyValue;
	}

	//#endregion

	//#region Component Lifecycle

	public constructor() {
		super();
		// Extend the SHARED store from Ch5LightBaseClass with the input properties
		// (no second store, no per-instance settings array).
		this._ch5Properties.add(Ch5LightInputBaseClass.LIGHT_INPUT_PROPERTY_SETTINGS);
	}

	public connectedCallback(): void {
		super.connectedCallback();
		this.initLightInputAttributes();
		this.updateFocusability();
	}

	public disconnectedCallback(): void {
		this.clearValueSyncTimer();
		super.disconnectedCallback();
	}

	public attributeChangedCallback(attr: string, oldValue: string | null, newValue: string | null): void {
		if (oldValue === newValue) {
			return;
		}
		switch (attr) {
			case 'feedbackmode':
				this.feedbackMode = newValue as TCh5LightFeedbackMode;
				break;
			case 'signalvaluesynctimeout':
				this.signalValueSyncTimeout = newValue === null || newValue.trim() === ''
					? Ch5LightInputBaseClass.DEFAULT_VALUE_SYNC_TIMEOUT
					: Number(newValue);
				break;
			case 'disabled':
				this.updateFocusability();
				break;
			default:
				super.attributeChangedCallback(attr, oldValue, newValue);
				break;
		}
	}

	//#endregion

	//#region Form Contract (ch5-form)

	/**
	 * Publishes the value held back by `feedbackmode="submit"`. Called by
	 * `<ch5-form>` on submit; a no-op in `direct` mode.
	 */
	public abstract submit(): void;

	/** Discards local edits and restores the last confirmed value. */
	public abstract reset(): void;

	/** Current value, used for the `dirty` / `clean` event details and by forms. */
	public abstract getValue(): boolean | string | number;

	/**
	 * `true` only when `feedbackmode="submit"` AND the displayed value differs from
	 * the confirmed one - identical to `Ch5CommonInput.getDirty()`.
	 */
	public getDirty(): boolean {
		return this.feedbackMode === 'submit' ? this._dirty : false;
	}

	/** Validity hook; components with real validation override it. */
	public getValid(): boolean {
		return true;
	}

	/** Marks the input dirty and, in `submit` mode, fires `dirty` / runs `ondirty`. */
	public setDirty(): void {
		this._dirty = true;
		this._clean = false;
		this.notifyInputState('dirty');
	}

	/** Marks the input clean (cancelling any pending revert) and fires `clean` / runs `onclean`. */
	public setClean(): void {
		this.clearValueSyncTimer();
		this._dirty = false;
		this._clean = true;
		this._submitted = false;
		this.notifyInputState('clean');
	}

	//#endregion

	//#region Protected Methods

	/**
	 * Reverts to {@link _cleanValue} when the revert timer expires without feedback.
	 * Implemented by the concrete input (only it knows its value type).
	 */
	protected abstract valueSync(): void;

	/** Schedules the revert - `Ch5Toggle.setDirtyHandler()`'s light equivalent. */
	protected armValueSyncTimer(): void {
		this.clearValueSyncTimer();
		this._valueSyncTimer = window.setTimeout(this._onValueSyncTimeout, this.signalValueSyncTimeout);
	}

	/** Cancels a pending revert. Safe to call when nothing is scheduled. */
	protected clearValueSyncTimer(): void {
		if (this._valueSyncTimer !== null) {
			clearTimeout(this._valueSyncTimer);
			this._valueSyncTimer = null;
		}
	}

	/**
	 * Reads `feedbackmode` / `signalvaluesynctimeout` from the DOM straight into the
	 * property store (bypassing the setters), since `attributeChangedCallback` does
	 * not fire on reconnect. Idempotent.
	 */
	protected initLightInputAttributes(): void {
		this._ch5Properties.setValue<string>(
			'feedbackMode',
			Ch5LightInputBaseClass.toFeedbackMode(this.getAttribute('feedbackmode'))
		);
		const timeout = Number(this.getAttribute('signalvaluesynctimeout'));
		this._ch5Properties.setValue<number>(
			'signalValueSyncTimeout',
			this.hasAttribute('signalvaluesynctimeout') && !isNaN(timeout)
				? timeout
				: Ch5LightInputBaseClass.DEFAULT_VALUE_SYNC_TIMEOUT
		);
	}

	/**
	 * Whether the HOST carries the keyboard focus. `true` for inputs the user
	 * operates on the host itself (e.g. the toggle); an input that renders a native
	 * focusable control (`<input>`, `<button>`) overrides this to `false` and lets
	 * that control own focus, exactly as `ch5-button` does.
	 */
	protected isHostFocusable(): boolean {
		return true;
	}

	/**
	 * Effective disabled state. The `receiveStateEnable` signal channel
	 * (`data-signal-enable`) wins over the author's static `disabled` whenever it is
	 * bound - the same priority the theme CSS applies.
	 */
	protected isInputDisabled(): boolean {
		const signalChannel = this.getAttribute(Ch5LightBaseClass.SIGNAL_ATTRIBUTE_ENABLE);
		if (signalChannel !== null) {
			return signalChannel === 'false';
		}
		return this.hasAttribute('disabled') && this.getAttribute('disabled')?.toLowerCase() !== 'false';
	}

	/**
	 * Keeps the host keyboard-reachable while enabled and unreachable while disabled
	 * (`ch5-toggle` does the same in `addAriaAttributes`). An author-supplied
	 * `tabindex` is never overwritten or removed - only the one we added is.
	 */
	protected updateFocusability(): void {
		if (!this.isHostFocusable()) {
			return;
		}
		if (this.isInputDisabled()) {
			if (this._ownsTabIndex) {
				this.removeAttribute('tabindex');
				this._ownsTabIndex = false;
			}
			this.blur();
			return;
		}
		if (!this.hasAttribute('tabindex')) {
			this.setAttribute('tabindex', '0');
			this._ownsTabIndex = true;
		}
	}

	/** Focusability must follow the `receiveStateEnable` signal too, not just `disabled`. */
	protected applyEnableState(enabled: boolean): void {
		super.applyEnableState(enabled);
		this.updateFocusability();
	}

	/**
	 * Evaluates an inline `ondirty` / `onclean` attribute like a native `onclick`
	 * (same contract as `Ch5LightPressable`'s `onpress` / `onrelease`). Read live off
	 * the host, so these attributes are never observed and cost nothing at idle.
	 */
	protected runInlineHandler(attr: 'ondirty' | 'onclean'): void {
		const code = this.getAttribute(attr);
		if (code !== null) {
			try {
				// tslint:disable-next-line: no-eval
				eval(code);
			}
			// tslint:disable-next-line: no-empty
			catch (e) {
				// Ignore
			}
		}
	}

	//#endregion

	//#region Helpers

	/** Dirty/clean notifications only exist in `submit` mode (mirrors `Ch5Toggle`). */
	private notifyInputState(state: 'dirty' | 'clean'): void {
		if (this.feedbackMode !== 'submit') {
			return;
		}
		this.dispatchEvent(new CustomEvent(state, {
			bubbles: true,
			cancelable: false,
			detail: { value: this.getValue() }
		}));
		this.runInlineHandler(state === 'dirty' ? 'ondirty' : 'onclean');
	}

	/** Coerces any attribute/property input to a valid mode, defaulting to `direct`. */
	private static toFeedbackMode(value: string | null | undefined): TCh5LightFeedbackMode {
		const mode = (value ?? '').trim().toLowerCase() as TCh5LightFeedbackMode;
		return Ch5LightInputBaseClass.FEEDBACK_MODES.indexOf(mode) < 0
			? Ch5LightInputBaseClass.FEEDBACK_MODES[0]
			: mode;
	}

	//#endregion
}
