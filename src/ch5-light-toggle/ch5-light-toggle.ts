import { Ch5LightBaseClass } from "../ch5-light-base/ch5-light-base-class";
import { ICh5LightPropertySettings } from "../ch5-light-base/ch5-light-properties";
import { Ch5LightSignal, TCh5LightSignalType } from "../ch5-light-base/ch5-light-signal";
import { Ch5SignalAttributeRegistry } from "../ch5-common/ch5-signal-attribute-registry";

// See ch5-light-toggle.md (same folder) for the full design reference: class
// hierarchy, signal wiring lifecycle, lazy DOM creation pattern, and the
// GC/allocation rules this file follows. Update that document alongside any
// behavior/API change made here.
export class Ch5LightToggle extends Ch5LightBaseClass {

	//#region Constants

	public static readonly ELEMENT_NAME = 'ch5-light-toggle';
	public static readonly PRIMARY_CSS_CLASS = 'ch5-light-toggle';
	public static readonly HANDLE_SHAPES: readonly string[] = ['circle', 'rectangle'];
	public static readonly SIZES: readonly string[] = ['x-small', 'small', 'regular', 'large', 'x-large'];

	/** Matches Ch5CommonInput._signalValueSyncTimeout, which legacy ch5-toggle inherits. */
	private static readonly DEFAULT_VALUE_SYNC_TIMEOUT = 1500;

	/**
	 * Property settings for the shared `_ch5Properties` store. STATIC so the array
	 * is built once per class, not per instance (avoids N allocations at scale).
	 * Safe to share: `add()` only reads each entry, never retains it.
	 */
	private static readonly PROPERTY_SETTINGS: ICh5LightPropertySettings[] = [
		{ name: 'label', default: '', type: 'string' },
		{ name: 'labelOn', default: '', type: 'string' },
		{ name: 'labelOff', default: '', type: 'string' },
		{ name: 'iconOn', default: '', type: 'string' },
		{ name: 'iconOff', default: '', type: 'string' },
		{ name: 'value', default: false, type: 'boolean' },
		{ name: 'signalValueSyncTimeout', default: Ch5LightToggle.DEFAULT_VALUE_SYNC_TIMEOUT, type: 'number' },
		{ name: 'receiveStateValue', default: '', type: 'string', contractName: true, direction: 'state', booleanJoin: 1 },
		{ name: 'receiveStateScriptLabelHtml', default: '', type: 'string', contractName: true, direction: 'state', stringJoin: 1 },
		{ name: 'sendEventOnClick', default: '', type: 'string', contractName: true, direction: 'event', booleanJoin: 1 }
	];

	/**
	 * Auto-generated from PROPERTY_SETTINGS to eliminate redundancy (DRY principle).
	 * Converts each camelCase property name to lowercase kebab-case.
	 */
	private static readonly OBSERVED_ATTRIBUTES = Ch5LightToggle.PROPERTY_SETTINGS.map(
		setting => setting.name.replace(/([A-Z])/g, match => match.toLowerCase()).toLowerCase()
	);

	//#endregion

	//#region Variables

	private _isInitialized = false;

	// Core DOM structure (always created)
	private _elContainer: HTMLElement = this;
	private _elHandle: HTMLSpanElement | null = null;

	// Optional DOM elements (created lazily when content is set)
	private _elLabel: HTMLSpanElement | null = null;
	private _elIconOff: HTMLElement | null = null;
	private _elLabelOff: HTMLSpanElement | null = null;
	private _elIconOn: HTMLElement | null = null;
	private _elLabelOn: HTMLSpanElement | null = null;
	private _elKnob: HTMLAnchorElement | null = null;

	// Cached onChange callbacks, allocated ONCE per instance. Do NOT inline these
	// as `() => this.handleX()` at the `set()` call sites: an inline arrow would
	// allocate a new closure on every setter call (even no-op sets), causing the GC
	// churn this "light" family avoids.
	private readonly _onLabelChange = () => this.handleLabel();
	private readonly _onLabelOnChange = () => this.handleLabelOn();
	private readonly _onLabelOffChange = () => this.handleLabelOff();
	private readonly _onIconOnChange = () => this.handleIconOn();
	private readonly _onIconOffChange = () => this.handleIconOff();
	private readonly _onValueChange = () => this.handleValue();

	// --- Receive signal wiring (opt-in) -------------------------------------
	// Opt-in: `_signals` is created LAZILY on first use, so signal-free toggles pay
	// nothing. Receive signal name-change and value-application callbacks are cached
	// class fields (subscribing runs on every reconnect).
	private _signals: Ch5LightSignal | null = null;
	private readonly _onReceiveStateValueChange = (oldSignalName: string) => this.handleReceiveStateValue(oldSignalName);
	private readonly _onSignalValueValue = (value: boolean) => this.applySignalValue(value);
	private readonly _onReceiveStateScriptLabelHtmlChange = (oldSignalName: string) => this.handleReceiveStateScriptLabelHtml(oldSignalName);
	private readonly _onSignalScriptLabelHtmlValue = (value: string) => this.applySignalScriptLabelHtml(value);

	// --- Click behavior ------------------------------------------------------
	// Legacy ch5-toggle binds a plain `click` listener on the host (no press/release).
	private _clickWired = false;
	private readonly _onClick = () => this.handleClick();

	// --- Dirty / clean value sync -------------------------------------------
	// Mirrors legacy setDirtyHandler()/valueSync(): a local click marks the value
	// dirty and, absent a confirming feedback signal, it reverts after the timeout.
	private _cleanValue = false;
	private _dirtyValue = false;
	private _valueSyncTimer: number | null = null;
	private readonly _onValueSyncTimeout = () => this.valueSync();

	//#endregion

	//#region Getters and Setters

	/**
	 * Main label. Rendered as HTML to match legacy ch5-toggle's handleLabel().
	 * Write-through target for the `receivestatescriptlabelhtml` signal.
	 */
	public set label(val: string) {
		if (this.receiveStateScriptLabelHtml) {
			return; // Signal has priority
		}
		this._ch5Properties.set<string>('label', val ?? '', this._onLabelChange);
	}
	public get label(): string {
		return this._ch5Properties.get<string>('label');
	}

	/**
	 * Text displayed inside the toggle when in the ON state (e.g., "ON", "I").
	 */
	public set labelOn(val: string) {
		this._ch5Properties.set<string>('labelOn', val ?? '', this._onLabelOnChange);
	}
	public get labelOn(): string {
		return this._ch5Properties.get<string>('labelOn');
	}

	/**
	 * Text displayed inside the toggle when in the OFF state (e.g., "OFF", "O").
	 */
	public set labelOff(val: string) {
		this._ch5Properties.set<string>('labelOff', val ?? '', this._onLabelOffChange);
	}
	public get labelOff(): string {
		return this._ch5Properties.get<string>('labelOff');
	}

	/**
	 * Icon class(es) displayed inside the toggle when in the ON state (e.g., "fas fa-check").
	 */
	public set iconOn(val: string) {
		this._ch5Properties.set<string>('iconOn', val ?? '', this._onIconOnChange);
	}
	public get iconOn(): string {
		return this._ch5Properties.get<string>('iconOn');
	}

	/**
	 * Icon class(es) displayed inside the toggle when in the OFF state (e.g., "fas fa-times").
	 */
	public set iconOff(val: string) {
		this._ch5Properties.set<string>('iconOff', val ?? '', this._onIconOffChange);
	}
	public get iconOff(): string {
		return this._ch5Properties.get<string>('iconOff');
	}

	/**
	 * Toggle state. Legacy declares no `nameForSignal` on `value`, so unlike `label`
	 * there is no signal-priority guard here — last writer wins.
	 */
	public set value(val: boolean) {
		this._ch5Properties.set<boolean>('value', val, this._onValueChange);
	}
	public get value(): boolean {
		return this._ch5Properties.get<boolean>('value');
	}

	/**
	 * Name of the boolean signal driving the toggle value. When set, the signal
	 * has priority over the static `value` attribute.
	 */
	public set receiveStateValue(val: string) {
		this._ch5Properties.set<string>('receiveStateValue', val ?? '', this._onReceiveStateValueChange);
	}
	public get receiveStateValue(): string {
		return this._ch5Properties.get<string>('receiveStateValue');
	}

	/**
	 * Name of the string signal driving the main label as HTML. When set, the signal
	 * has priority over the static `label` attribute.
	 */
	public set receiveStateScriptLabelHtml(val: string) {
		this._ch5Properties.set<string>('receiveStateScriptLabelHtml', val ?? '', this._onReceiveStateScriptLabelHtmlChange);
	}
	public get receiveStateScriptLabelHtml(): string {
		return this._ch5Properties.get<string>('receiveStateScriptLabelHtml');
	}

	/**
	 * Milliseconds a locally-changed `value` stays before reverting to the last
	 * feedback-confirmed value. Legacy inherits this from Ch5CommonInput.
	 */
	public set signalValueSyncTimeout(val: number) {
		const timeout = Number(val);
		this._ch5Properties.set<number>(
			'signalValueSyncTimeout',
			isNaN(timeout) ? Ch5LightToggle.DEFAULT_VALUE_SYNC_TIMEOUT : timeout
		);
	}
	public get signalValueSyncTimeout(): number {
		return this._ch5Properties.get<number>('signalValueSyncTimeout');
	}

	/**
	 * Name of the boolean signal to publish on user interaction. Legacy sends a
	 * momentary pulse (true then false), not the resulting toggle state.
	 */
	public set sendEventOnClick(val: string) {
		this._ch5Properties.set<string>('sendEventOnClick', val ?? '');
	}
	public get sendEventOnClick(): string {
		return this._ch5Properties.get<string>('sendEventOnClick');
	}

	//#endregion

	//#region Static Methods

	public static registerCustomElement() {
		if (typeof window === "object"
			&& typeof window.customElements === "object"
			&& typeof window.customElements.define === "function"
			&& window.customElements.get(Ch5LightToggle.ELEMENT_NAME) === undefined) {
			window.customElements.define(Ch5LightToggle.ELEMENT_NAME, Ch5LightToggle);
		}
	}

	public static get observedAttributes(): string[] {
		return [
			...Ch5LightBaseClass.LIGHT_BASE_OBSERVED_ATTRIBUTES,
			...Ch5LightToggle.OBSERVED_ATTRIBUTES,
			// Not backed by the store; observed only to keep the ARIA state in sync,
			// mirroring legacy addAriaAttributes().
			'disabled',
			Ch5LightBaseClass.SIGNAL_ATTRIBUTE_ENABLE
		];
	}

	/**
	 * Registers signal attribute types for this component in the global signal registry.
	 * Called once at module load. Auto-generates registry entries from PROPERTY_SETTINGS.
	 */
	public static registerSignalAttributeTypes(): void {
		// Start with base class signal attribute entries, then merge ch5-light-toggle's own.
		// Uses the shared generateRegistryEntriesFromSettings helper to eliminate code duplication.
		const registryEntries = Ch5LightBaseClass.getBaseSignalAttributeEntries();
		(Ch5LightBaseClass as any).generateRegistryEntriesFromSettings(
			Ch5LightToggle.PROPERTY_SETTINGS,
			registryEntries
		);

		Ch5SignalAttributeRegistry.instance.addElementAttributeEntries(
			Ch5LightToggle.ELEMENT_NAME,
			registryEntries
		);
	}

	//#endregion

	//#region Component Lifecycle

	public constructor() {
		super();
		// Register this component's attributes on the SHARED property store from
		// Ch5LightBaseClass, using the static PROPERTY_SETTINGS (no per-instance alloc).
		this._ch5Properties.add(Ch5LightToggle.PROPERTY_SETTINGS);
	}

	public attributeChangedCallback(attr: string, oldValue: string | null, newValue: string | null): void {
		if (oldValue === newValue) {
			return;
		}
		this.logStart('attributeChangedCallback');
		this.log('ch5-light-toggle attributeChangedCallback(', attr, oldValue, newValue, ')');
		switch (attr) {
			case 'label':
				this.label = newValue ?? '';
				break;
			case 'labelon':
				this.labelOn = newValue ?? '';
				break;
			case 'labeloff':
				this.labelOff = newValue ?? '';
				break;
			case 'iconon':
				this.iconOn = newValue ?? '';
				break;
			case 'iconoff':
				this.iconOff = newValue ?? '';
				break;
			case 'value':
				// Legacy declares valueOnAttributeEmpty: false, so a bare `value` is OFF.
				this.value = newValue !== null && newValue.trim() === ''
					? false
					: this.coerceBooleanAttribute('value', false);
				break;
			case 'disabled':
			case Ch5LightBaseClass.SIGNAL_ATTRIBUTE_ENABLE:
				this.handleAriaState();
				break;
			case 'receivestatevalue':
				this.receiveStateValue = newValue ?? '';
				break;
			case 'receivestatescriptlabelhtml':
				this.receiveStateScriptLabelHtml = newValue ?? '';
				break;
			case 'signalvaluesynctimeout':
				this.signalValueSyncTimeout = newValue === null || newValue.trim() === ''
					? Ch5LightToggle.DEFAULT_VALUE_SYNC_TIMEOUT
					: Number(newValue);
				break;
			case 'sendeventonclick':
				this.sendEventOnClick = newValue ?? '';
				break;
			default:
				// Delegate base attributes (show / disabled / debug / trace / receivestateenable / receivestateshow / sendeventonshow) to Ch5LightBaseClass.
				super.attributeChangedCallback(attr, oldValue, newValue);
				break;
		}
		this.logStop();
	}

	/**
	 * Default host ARIA role (applied in `connectedCallback`) when the author has
	 * not set `role`. Non-observed, so it stays off the attribute-change path.
	 */
	protected getDefaultRole(): string | null {
		return 'switch';
	}

	/**
	 * The toggle's STATIC property settings (the same array passed to
	 * `_ch5Properties.add()`), exposed so `Ch5LightBaseClass.applyContractName` can
	 * read the co-located `contractName: true` flags at connect — mirroring how
	 * `ch5-button` declares the flag on its signal attribute registry entries.
	 * Returning the static array keeps the contract path zero-per-instance, and is
	 * only read when a `contractname` attribute is actually present.
	 */
	protected getContractPropertySettings(): readonly ICh5LightPropertySettings[] {
		return Ch5LightToggle.PROPERTY_SETTINGS;
	}

	/**
	 * Called when the Ch5LightToggle component is first connected to the DOM
	 */
	public connectedCallback() {
		this.logStart('connectedCallback()');
		if (!this._isInitialized) {
			this.createInternalHtml();
			this.handleLabel();
			this.handleLabelOn();
			this.handleLabelOff();
			this.handleIconOn();
			this.handleIconOff();
			this.handleValue();
			this._isInitialized = true;
		}

		// Reattach the kept subtree only if it detached (survives reconnect cycles).
		if (this._elHandle && this._elHandle.parentNode !== this) {
			this._elContainer.appendChild(this._elHandle);
		}

		// Legacy binds a plain click listener on the host in attachEventListeners().
		if (!this._clickWired) {
			this.addEventListener('click', this._onClick);
			this._clickWired = true;
		}

		// Apply base attributes (show / disabled / receivestateenable / receivestateshow / sendeventonshow)
		// last, once the toggle exists so the overridden disabled handler can reach it.
		// Idempotent on reconnect.
		super.connectedCallback();

		// (Re)subscribe to receive signals. No-op when none are set; safe on reconnect
		// (disconnect tore down the subscription but kept the name).
		this.subscribeReceiveStateValue();
		this.subscribeReceiveStateScriptLabelHtml();

		// Legacy seeds the confirmed value from the initial attribute at connect.
		this._cleanValue = this.value;

		this.handleAriaState();

		this.logStop();
	}

	public disconnectedCallback() {
		this.logStart('disconnectedCallback()');

		// Release signal subscriptions (names kept so connectedCallback re-subscribes).
		this.clearSignalSubscription(this.receiveStateValue);
		this.clearSignalSubscription(this.receiveStateScriptLabelHtml);

		this.clearValueSyncTimer();

		if (this._clickWired) {
			this.removeEventListener('click', this._onClick);
			this._clickWired = false;
		}

		// Let the base release its own opt-in subscriptions (receiveStateEnable / receiveStateShow).
		super.disconnectedCallback();
		this.logStop();
	}

	//#endregion

	//#region Protected/Private Methods

	private createInternalHtml() {
		this.log('createInternalHtml()');
		this.clearComponentContent();

		// clearComponentContent() detached the old children, so null the cached refs
		// to force the handlers to recreate them.
		this._elLabel = null;
		this._elHandle = null;
		this._elIconOff = null;
		this._elLabelOff = null;
		this._elIconOn = null;
		this._elLabelOn = null;
		this._elKnob = null;

		this._elContainer = this;
		this._elContainer.classList.add(Ch5LightToggle.PRIMARY_CSS_CLASS);

		// Create the handle (always present - contains the sliding knob and on/off content)
		this._elHandle = document.createElement('span');
		this._elHandle.classList.add(`${Ch5LightToggle.PRIMARY_CSS_CLASS}__handle`);

		// Create the knob (the sliding part - always present)
		this._elKnob = document.createElement('a');
		this._elKnob.className = `${Ch5LightToggle.PRIMARY_CSS_CLASS}__knob`;

		// Append knob to handle (always)
		this._elHandle.appendChild(this._elKnob);

		this._elContainer.appendChild(this._elHandle);
	}

	/**
	 * Clear the content of component in order to avoid duplication of elements
	 */
	private clearComponentContent() {
		// Use a single native operation instead of repeated removeChild calls.
		this.replaceChildren();
	}

	/**
	 * Handles the main label: creates the element when content is set, destroys it when empty.
	 * LAZY OPTIMIZATION: Only creates the DOM node when there's content to show.
	 */
	private handleLabel() {
		this.log('handleLabel(', this.label, ')');
		if (!this._elHandle) {
			return;
		}

		const hasContent = this.label && this.label.trim().length > 0;

		if (hasContent) {
			// Create the label element if it doesn't exist
			if (!this._elLabel) {
				this._elLabel = document.createElement('span');
				this._elLabel.classList.add(`${Ch5LightToggle.PRIMARY_CSS_CLASS}__label`);
				// Insert before the handle
				this.insertBefore(this._elLabel, this._elHandle);
			}
			// Legacy ch5-toggle renders `label` as HTML so receivestatescriptlabelhtml
			// markup arrives through the same slot.
			this._elLabel.innerHTML = this.decodeInnerHTMLForAttribute(this.label);
			this._elLabel.hidden = false;
		} else {
			// Remove the label element if it exists and is empty
			if (this._elLabel) {
				this._elLabel.remove();
				this._elLabel = null;
			}
		}
	}

	/**
	 * Converts HTML entities back to markup so authors can escape template syntax.
	 */
	private decodeInnerHTMLForAttribute(innerHTML: string): string {
		return innerHTML
			.replace(/&lt;/g, '<')
			.replace(/&gt;/g, '>')
			.replace(/&quot;/g, '"')
			.replace(/&apos;/g, "'")
			.replace(/&amp;/g, '&');
	}

	/**
	 * Handles the "on" label inside the toggle: creates when content is set, destroys when empty.
	 * LAZY OPTIMIZATION: Only creates the DOM node when there's content.
	 */
	private handleLabelOn() {
		this.log('handleLabelOn(', this.labelOn, ')');
		if (!this._elHandle) {
			return;
		}

		const hasContent = this.labelOn && this.labelOn.trim().length > 0;

		if (hasContent) {
			// Create the label element if it doesn't exist
			if (!this._elLabelOn) {
				this._elLabelOn = document.createElement('span');
				this._elLabelOn.classList.add(`${Ch5LightToggle.PRIMARY_CSS_CLASS}__on-label`);
				this._elHandle.appendChild(this._elLabelOn);
			}
			this._elLabelOn.innerText = this.labelOn;
		} else {
			// Remove the label element if it exists and is empty
			if (this._elLabelOn) {
				this._elLabelOn.remove();
				this._elLabelOn = null;
			}
		}
	}

	/**
	 * Handles the "off" label inside the toggle: creates when content is set, destroys when empty.
	 * LAZY OPTIMIZATION: Only creates the DOM node when there's content.
	 */
	private handleLabelOff() {
		this.log('handleLabelOff(', this.labelOff, ')');
		if (!this._elHandle) {
			return;
		}

		const hasContent = this.labelOff && this.labelOff.trim().length > 0;

		if (hasContent) {
			// Create the label element if it doesn't exist
			if (!this._elLabelOff) {
				this._elLabelOff = document.createElement('span');
				this._elLabelOff.classList.add(`${Ch5LightToggle.PRIMARY_CSS_CLASS}__off-label`);
				this._elHandle.appendChild(this._elLabelOff);
			}
			this._elLabelOff.innerText = this.labelOff;
		} else {
			// Remove the label element if it exists and is empty
			if (this._elLabelOff) {
				this._elLabelOff.remove();
				this._elLabelOff = null;
			}
		}
	}

	/**
	 * Handles the "on" icon inside the toggle: creates when classes are set, destroys when empty.
	 * LAZY OPTIMIZATION: Only creates the DOM node when there are classes.
	 */
	private handleIconOn() {
		this.log('handleIconOn(', this.iconOn, ')');
		if (!this._elHandle) {
			return;
		}

		const hasContent = this.iconOn && this.iconOn.trim().length > 0;

		if (hasContent) {
			// Create the icon element if it doesn't exist
			if (!this._elIconOn) {
				this._elIconOn = document.createElement('i');
				this._elIconOn.classList.add(`${Ch5LightToggle.PRIMARY_CSS_CLASS}__on-icon`);
				this._elHandle.appendChild(this._elIconOn);
			}

			// Clear old classes and apply new ones
			this._elIconOn.className = `${Ch5LightToggle.PRIMARY_CSS_CLASS}__on-icon`;
			this.iconOn.split(' ').forEach((className: string) => {
				if (className.trim()) {
					this._elIconOn!.classList.add(className.trim());
				}
			});
		} else {
			// Remove the icon element if it exists and is empty
			if (this._elIconOn) {
				this._elIconOn.remove();
				this._elIconOn = null;
			}
		}
	}

	/**
	 * Handles the "off" icon inside the toggle: creates when classes are set, destroys when empty.
	 * LAZY OPTIMIZATION: Only creates the DOM node when there are classes.
	 */
	private handleIconOff() {
		this.log('handleIconOff(', this.iconOff, ')');
		if (!this._elHandle) {
			return;
		}

		const hasContent = this.iconOff && this.iconOff.trim().length > 0;

		if (hasContent) {
			// Create the icon element if it doesn't exist
			if (!this._elIconOff) {
				this._elIconOff = document.createElement('i');
				this._elIconOff.classList.add(`${Ch5LightToggle.PRIMARY_CSS_CLASS}__off-icon`);
				this._elHandle.appendChild(this._elIconOff);
			}

			// Clear old classes and apply new ones
			this._elIconOff.className = `${Ch5LightToggle.PRIMARY_CSS_CLASS}__off-icon`;
			this.iconOff.split(' ').forEach((className: string) => {
				if (className.trim()) {
					this._elIconOff!.classList.add(className.trim());
				}
			});
		} else {
			// Remove the icon element if it exists and is empty
			if (this._elIconOff) {
				this._elIconOff.remove();
				this._elIconOff = null;
			}
		}
	}

	/**
	 * Handles the toggle value (on/off state). Legacy reflects `checked` (not `value`)
	 * and records the value as dirty pending feedback confirmation.
	 */
	private handleValue() {
		this.log('handleValue(', this.value, ')');
		const value = this.value;
		this._dirtyValue = value;

		if (value) {
			this.setAttribute('checked', '');
		} else {
			this.removeAttribute('checked');
		}
		this.handleAriaState();
	}

	/**
	 * Legacy addAriaAttributes(): keeps aria-checked / aria-disabled / tabindex in
	 * step with the current state.
	 */
	private handleAriaState(): void {
		const disabled = this.isDisabled();
		if (disabled) {
			this.removeAttribute('tabindex');
			this.blur();
		} else {
			this.setAttribute('tabindex', '0');
		}
		this.setAttribute('aria-checked', this.value ? 'true' : 'false');
		this.setAttribute('aria-disabled', disabled ? 'true' : 'false');
	}

	/**
	 * Same precedence the theme uses: the receivestateenable channel outranks the
	 * author's static `disabled`.
	 */
	private isDisabled(): boolean {
		const signalEnable = this.getAttribute(Ch5LightBaseClass.SIGNAL_ATTRIBUTE_ENABLE);
		return signalEnable !== null ? signalEnable === 'false' : this.hasAttribute('disabled');
	}

	// --- Shared signal plumbing ----------------------------------------------
	// The three helpers below hold the ONLY subscribe/unsubscribe/channel-teardown
	// logic; each receiveState* wrapper just supplies its name, type and value
	// handler. Off the hot path (fire only on connect/disconnect/attr change).

	/**
	 * Lazily creates the shared signal helper (only for toggles that use a signal)
	 * and subscribes `onValue` to `signalName`. Idempotent: no-op when the name is
	 * empty or already subscribed.
	 */
	private subscribeSignal<T extends string | number | boolean>(
		signalName: string,
		signalType: TCh5LightSignalType,
		onValue: (value: T) => void
	): void {
		if (!signalName || (this._signals !== null && this._signals.isSubscribedTo(signalName))) {
			return;
		}
		(this._signals ??= new Ch5LightSignal()).subscribe<T>(signalName, signalType, onValue);
	}

	/**
	 * Releases one signal name's subscription, leaving the stored name intact so a
	 * reconnect can re-subscribe. No-op when nothing was ever subscribed.
	 */
	private clearSignalSubscription(signalName: string): void {
		if (this._signals !== null) {
			this._signals.unsubscribe(signalName);
		}
	}

	/**
	 * Reacts to a `receivestatevalue` name change (`oldSignalName` = previous name,
	 * for unsubscription): tears down the old subscription, then (re)subscribes when
	 * connected.
	 */
	private handleReceiveStateValue(oldSignalName: string): void {
		this.log('handleReceiveStateValue(', oldSignalName, ')');
		this.clearSignalSubscription(oldSignalName);

		const signalName = this.receiveStateValue;
		if (signalName && this.isConnected) {
			this.subscribeReceiveStateValue();
		}
	}

	/** Subscribes the `receivestatevalue` boolean signal to {@link applySignalValue}. */
	private subscribeReceiveStateValue(): void {
		this.log('subscribeReceiveStateValue()');
		this.subscribeSignal<boolean>(
			this.receiveStateValue,
			'boolean',
			this._onSignalValueValue
		);
	}

	/**
	 * Writes a signal-delivered value to the internal store and triggers a re-render.
	 * Legacy also adopts it as the confirmed value and cancels any pending revert.
	 */
	private applySignalValue(value: boolean): void {
		this.log('applySignalValue(', value, ')');
		this.value = value;
		this._cleanValue = value;
		this.clearValueSyncTimer();
	}

	/**
	 * Reacts to a `receivestatescriptlabelhtml` name change: tears down the old
	 * subscription, then (re)subscribes when connected.
	 */
	private handleReceiveStateScriptLabelHtml(oldSignalName: string): void {
		this.log('handleReceiveStateScriptLabelHtml(', oldSignalName, ')');
		this.clearSignalSubscription(oldSignalName);

		const signalName = this.receiveStateScriptLabelHtml;
		if (signalName && this.isConnected) {
			this.subscribeReceiveStateScriptLabelHtml();
		}
	}

	/** Subscribes the `receivestatescriptlabelhtml` string signal to {@link applySignalScriptLabelHtml}. */
	private subscribeReceiveStateScriptLabelHtml(): void {
		this.log('subscribeReceiveStateScriptLabelHtml()');
		this.subscribeSignal<string>(
			this.receiveStateScriptLabelHtml,
			'string',
			this._onSignalScriptLabelHtmlValue
		);
	}

	/**
	 * Writes signal-delivered markup into the `label` slot, matching legacy's
	 * setForSignalResponse("label", ...) — there is no separate element for it.
	 */
	private applySignalScriptLabelHtml(value: string): void {
		this.log('applySignalScriptLabelHtml(', value, ')');
		// Use setValue to bypass the setter's signal-priority guard
		this._ch5Properties.setValue<string>('label', value ?? '');
		this.handleLabel();
	}

	/**
	 * Legacy handleClick + toggleChecked: flip the value, pulse the send signal,
	 * dispatch `change`, and arm the revert timer.
	 */
	private handleClick(): void {
		this.log('handleClick()');
		// Real pointer clicks are already blocked by the theme's pointer-events rule;
		// this mirrors that precedence for programmatic .click() calls.
		if (this.isDisabled()) {
			return;
		}
		this.toggleChecked();
	}

	/** Flips the toggle exactly as legacy's public toggleChecked() does. */
	public toggleChecked(): void {
		this.value = !this.value;

		this.armValueSyncTimer();
		this.handleSendEventOnClick();

		this.dispatchEvent(new CustomEvent('change', { detail: { value: this.value }, bubbles: true }));
	}

	/** Legacy sends a momentary pulse (true then false), not the resulting state. */
	private handleSendEventOnClick(): void {
		const signalName = this.sendEventOnClick;
		if (!signalName) {
			return;
		}
		const signals = (this._signals ??= new Ch5LightSignal());
		signals.sendBoolean(signalName, true);
		signals.sendBoolean(signalName, false);
	}

	/** Legacy setDirtyHandler(): schedules the revert to the confirmed value. */
	private armValueSyncTimer(): void {
		this.clearValueSyncTimer();
		this._valueSyncTimer = window.setTimeout(this._onValueSyncTimeout, this.signalValueSyncTimeout);
	}

	/**
	 * Legacy valueSync(): if no feedback confirmed the local change, snap back to
	 * the last confirmed value.
	 */
	private valueSync(): void {
		this.log('valueSync()');
		this._valueSyncTimer = null;
		if (this._dirtyValue !== this._cleanValue) {
			this.value = this._cleanValue;
		}
	}

	private clearValueSyncTimer(): void {
		if (this._valueSyncTimer !== null) {
			clearTimeout(this._valueSyncTimer);
			this._valueSyncTimer = null;
		}
	}

	//#endregion

	//#region Helpers

	/**
	 * Coerces a boolean attribute from the DOM. Mirrors Ch5LightBaseClass pattern.
	 */
	protected coerceBooleanAttribute(attrName: string, defaultValue: boolean): boolean {
		if (!this.hasAttribute(attrName)) {
			return defaultValue;
		}
		const val = this.getAttribute(attrName);
		if (val === null || val === 'false') {
			return false;
		}
		return true;
	}

	//#endregion
}

// Module side-effects: register the custom element and signal attribute types on script load.
Ch5LightToggle.registerCustomElement();
Ch5LightToggle.registerSignalAttributeTypes();
