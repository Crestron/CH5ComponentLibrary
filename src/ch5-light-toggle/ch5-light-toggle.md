# `ch5-light-toggle` — Design & Maintenance Reference

> **Living document.** This file is the source of truth for how `Ch5LightToggle`
> (and the `Ch5LightBaseClass` it extends) is designed, why it is designed that
> way, and how to extend it safely. Whenever you change
> [ch5-light-toggle.ts](ch5-light-toggle.ts) or
> [ch5-light-base-class.ts](../ch5-light-base/ch5-light-base-class.ts) in a way
> that affects behavior, public API, or the design rules below, **update this
> file in the same change**. Treat stale sections here as a bug.

---

## 1. What this component is

`ch5-light-toggle` (`Ch5LightToggle`) is a **lightweight, high-density
alternative to `ch5-toggle`**. It is built for screens that need hundreds or
thousands of simultaneous toggle instances (e.g. settings panels, control
matrices) where the full `Ch5Common` / `Ch5BaseClass` machinery (lodash,
`Ch5Properties`, `MutationObserver`, full signal subscription framework, etc.)
is too heavy per-instance.

**Key optimization: LAZY DOM CREATION.** Unlike the old `ch5-toggle`, which
always creates 5 DOM elements (label, iconOn, iconOff, labelOn, labelOff) even
when empty, `ch5-light-toggle` **only creates elements when they have content**.
At 1000 instances with no labels/icons, this saves **5000 DOM nodes** vs the
old toggle.

It supports **full feature parity with `ch5-toggle`** but with smarter resource
management:

| Feature | Supported? | Implementation |
|---|---|---|
| `value` (on/off state) | ✅ | Reflected as the `checked` attribute + `aria-checked` |
| `handleshape` (circle/rectangle) | ✅ | Pure-CSS (styled via `[handleshape]` selector, no JS) |
| `size` (x-small → x-large) | ✅ | Pure-CSS (styled via `[size]` selector, no JS) |
| `label` | ✅ | **Lazy DOM**: element created only when content is set |
| `labelOn` / `labelOff` | ✅ | **Lazy DOM**: element created only when content is set |
| `iconOn` / `iconOff` | ✅ | **Lazy DOM**: element created only when content is set |
| `receivestatevalue` (signal → value) | ✅ | Boolean signal with write-through |
| `receivestatescriptlabelhtml` (signal → label) | ✅ | String signal written into the `label` slot as HTML |
| `sendeventonclick` | ✅ | Momentary pulse (`true` then `false`) on click |
| `signalvaluesynctimeout` | ✅ | Reverts an unconfirmed local change after the timeout. Via `Ch5LightInputBaseClass` |
| `change` event | ✅ | `CustomEvent<{ value }>`, bubbling |
| `feedbackmode="submit"` | ✅ | Via `Ch5LightInputBaseClass` — holds the value until `<ch5-form>` submits |
| `submit()` / `reset()` / `getDirty()` / `getValid()` | ✅ | The duck-typed `<ch5-form>` contract |
| `dirty` / `clean` events + `ondirty` / `onclean` | ✅ | Bubbling `CustomEvent<{ value }>`; inline handlers eval'd, `submit` mode only |
| `focus` / `blur` | ✅ | Host-level: `Ch5LightInputBaseClass` manages `tabindex` and blurs on disable |
| `show` / `noshowtype` / `disabled` | ✅ | Via `Ch5LightBaseClass` |
| `customClass` / `customStyle` | ✅ | Applied to the host; `receiveStateCustomClass` / `receiveStateCustomStyle` signals override the static values while bound |
| `orientation` (horizontal/vertical) | ✅ | CSS-only host attribute; vertical mode swaps the track axes and knob travel using the selected size's theme dimensions |

### Dimensional compatibility

Default dimensions **match the old `ch5-toggle`** exactly:
- Regular size: **80px × 20px** minimum (track width × height)
- Knob: **20px × 20px**
- Size variants: same as old toggle (x-small, small, regular, large, x-large)

---

## 2. Class hierarchy

```mermaid
graph TD
    HTMLElement --> Ch5LightBaseClass
    Ch5LightBaseClass --> Ch5LightInputBaseClass
    Ch5LightInputBaseClass --> Ch5LightToggle
    Ch5LightProperties -. "owned by (1 instance)" .-> Ch5LightBaseClass
    Ch5LightSignal -. "owned lazily (0..1 instance)" .-> Ch5LightToggle
```

- **[Ch5LightBaseClass](../ch5-light-base/ch5-light-base-class.ts)** — abstract
  base for the whole "light" family. Extends `HTMLElement` directly (no
  `Ch5Common`). Owns the `Ch5LightProperties` store and handles `show` /
  `noshowtype`, `receivestateenable`, `receivestateshow`, `sendeventonshow`,
  `disabled` (the only attributes common to every light component).
- **[Ch5LightInputBaseClass](../ch5-light-base/ch5-light-input-base-class.ts)** —
  the lightweight counterpart of the heavy `Ch5CommonInput`, and the layer any
  light component extends to participate in `<ch5-form>`. It adds only what a
  *form input* needs: `feedbackmode`, `signalvaluesynctimeout`, the
  dirty/clean bookkeeping (`_dirty`, `_clean`, `_submitted`, `_cleanValue`,
  `_dirtyValue`), the shared value-sync timer (`armValueSyncTimer()` /
  `clearValueSyncTimer()` → abstract `valueSync()`), the `getDirty()` /
  `getValid()` / abstract `submit()` / `reset()` / `getValue()` contract, the
  `dirty` / `clean` events with their inline `ondirty` / `onclean` handlers,
  and host focusability (`tabindex` management + `blur()` on disable).
  Components that are not form inputs — `ch5-button` — keep extending
  `Ch5LightBaseClass` directly and pay none of this cost.
- **[Ch5LightProperties](../ch5-light-base/ch5-light-properties.ts)** — a
  minimal, dependency-free key/value store with change-detection (`set` only
  invokes its callback when the value actually changed). One instance is
  created by `Ch5LightBaseClass` and **shared** — derived classes call
  `_ch5Properties.add(...)` to register their own attributes on the *same*
  store instead of allocating a second one.
- **[Ch5LightSignal](../ch5-light-base/ch5-light-signal.ts)** — a thin,
  reusable subscribe/unsubscribe wrapper around `Ch5Signal` /
  `Ch5SignalFactory` (the same signal bus the rest of the library uses).
  Created **lazily**, only for toggles that actually use a `receivestate*`
  or `sendevent*` signal attribute.
- **Ch5LightToggle** — this component. Owns its own DOM (with lazy creation
  for optional elements) and wires the signals and the click behavior.

> **No `Ch5LightPressable`.** Legacy `ch5-toggle` binds a plain `click` listener
> in `attachEventListeners()` and has no `pressed` attribute and no
> `press`/`release` events. This component matches that.

### Why not extend `Ch5Common` / `Ch5BaseClass`?

Documented in [ch5-light-base-class.ts](../ch5-light-base/ch5-light-base-class.ts):
no lodash, no `MutationObserver`, no debounce timers, no signal machinery in
the base class itself. The per-instance footprint is close to a bare custom
element. See §8 for the specific GC/allocation rules this imposes on derived
components.

---

## 3. File map

| File | Responsibility |
|---|---|
| [ch5-light-toggle.ts](ch5-light-toggle.ts) | This component: DOM creation, attribute wiring, signal wiring |
| [index.ts](index.ts) | Barrel export (`export * from './ch5-light-toggle'`) |
| [../ch5-light-base/ch5-light-base-class.ts](../ch5-light-base/ch5-light-base-class.ts) | Abstract base: `show` / `noshowtype` / `receivestateenable` / `receivestateshow` / `sendeventonshow`, lifecycle contract |
| [../ch5-light-base/ch5-light-input-base-class.ts](../ch5-light-base/ch5-light-input-base-class.ts) | Abstract form-input base: `feedbackmode`, `signalvaluesynctimeout`, dirty/clean state + events, value-sync timer, `<ch5-form>` contract, focusability |
| [../ch5-light-base/ch5-light-properties.ts](../ch5-light-base/ch5-light-properties.ts) | Shared property store (get/set/add, change-detection only) |
| [../ch5-light-base/ch5-light-signal.ts](../ch5-light-base/ch5-light-signal.ts) | Shared signal subscribe/unsubscribe helper |
| `_light-toggle.scss` *(theme repo — not in this workspace)* | CSS for track, handle, animations, and `handleshape` variants |

---

## 4. Public API

### Attributes / properties

| Attribute (lowercase) | Property (camelCase) | Type | Default | Notes |
|---|---|---|---|---|
| `value` | `value` | `boolean` | `false` | Toggle state. Reflected to the host as the **`checked`** attribute (presence = ON) plus `aria-checked`. The `value` attribute itself is never written back. A bare `value` (empty string) resolves to `false`. While `receivestatevalue` is bound, its signal takes priority over static attribute and property writes; clearing the binding restores the current static `value` attribute (or `false` when absent). |
| `label` | `label` | `string` | `''` | Main label text above/beside toggle. **LAZY**: element created only when set. |
| `labelon` | `labelOn` | `string` | `''` | Text inside toggle when ON (e.g., "ON", "I"). **LAZY**: element created only when set. |
| `labeloff` | `labelOff` | `string` | `''` | Text inside toggle when OFF (e.g., "OFF", "O"). **LAZY**: element created only when set. |
| `iconon` | `iconOn` | `string` (classes) | `''` | Icon class(es) inside toggle when ON (e.g., "fas fa-check"). **LAZY**: element created only when set. |
| `iconoff` | `iconOff` | `string` (classes) | `''` | Icon class(es) inside toggle when OFF (e.g., "fas fa-times"). **LAZY**: element created only when set. |
| `handleshape` | `handleShape` | enum | `circle` | One of `'circle'`, `'rectangle'`. The property setter reflects valid values to the host attribute and falls back to `circle` for invalid inputs. Rendering remains **pure-CSS** via `[handleshape]` selectors; no property-store entry or observed callback is needed. |
| `size` | `size` | enum | `regular` | One of `'x-small'`, `'small'`, `'regular'`, `'large'`, `'x-large'`. The property setter reflects valid values to the host attribute and falls back to `regular` for invalid inputs. Rendering remains **pure-CSS** via `[size]` selectors; no property-store entry or observed callback is needed. |
| `receivestatevalue` | `receiveStateValue` | `string` (signal name) | `''` | Boolean signal driving toggle value. Takes priority while bound; clearing it restores the current static `value` attribute. |
| `receivestatescriptlabelhtml` | `receiveStateScriptLabelHtml` | `string` (signal name) | `''` | String signal written into the `label` slot as HTML. Takes priority over static `label` while bound; clearing it restores the current static `label` attribute. |
| `customclass` | `customClass` | `string` | `''` | Additional host class names. Replaced when changed; classes are removed when the value is cleared. |
| `customstyle` | `customStyle` | `string` | `''` | Inline CSS text applied to the host's `style.cssText`. |
| `receivestatecustomclass` | `receiveStateCustomClass` | `string` (signal name) | `''` | String signal that overrides `customClass` while bound; removing the binding restores the static `customclass` attribute. |
| `receivestatecustomstyle` | `receiveStateCustomStyle` | `string` (signal name) | `''` | String signal that overrides `customStyle` while bound; removing the binding restores the static `customstyle` attribute. |
| `signalvaluesynctimeout` | `signalValueSyncTimeout` | `number` (ms) | `1500` | Inherited from `Ch5LightInputBaseClass`. How long a locally-changed `value` is held before reverting to the last feedback-confirmed value. |
| `feedbackmode` | `feedbackMode` | `'direct'\|'submit'` | `'direct'` | Inherited from `Ch5LightInputBaseClass`. `direct` publishes on every click (today's behavior, unchanged). `submit` holds the change locally — nothing is published and no timer is armed — until an enclosing `<ch5-form>` calls `submit()`. Invalid values fall back to `direct`. Never reflected to the DOM. |
| `sendeventonclick` | `sendEventOnClick` | `string` (signal name) | `''` | **Send** signal. Publishes a momentary pulse — `true` immediately followed by `false` — on each click, matching legacy. |
| `show` | `show` | `boolean` | `true` | Inherited from `Ch5LightBaseClass` |
| `noshowtype` | `noshowType` | `'display'\|'visibility'\|'remove'` | `'display'` | Inherited from `Ch5LightBaseClass` |
| `disabled` | *(none)* | boolean | — | Styling is still entirely CSS (`[disabled]:not([disabled="false" i])`), matching `ch5-button`. It **is** observed by `Ch5LightInputBaseClass` for one reason only: to drop `tabindex` and `blur()` the host so a disabled toggle cannot be keyboard-focused. Clicks are additionally guarded in `handleClick()`. |
| `ondirty` / `onclean` | *(none)* | inline handler | — | Read live off the host and `eval`'d when the matching event fires — never observed, no store entry, zero idle cost. Mirrors the native `onclick` convention and `Ch5LightPressable`'s `onpress` / `onrelease`. |
| `receivestateenable` | `receiveStateEnable` | `string` (signal name) | `''` | Inherited from `Ch5LightBaseClass` |
| `receivestateshow` | `receiveStateShow` | `string` (signal name) | `''` | Inherited from `Ch5LightBaseClass` |
| `receivestateshowpulse` | `receiveStateShowPulse` | `string` (signal name) | `''` | Sets `show="true"` on a false-to-true edge. Accepts plain booleans and `repeatdigital` values, matching `Ch5Common`. |
| `receivestatehidepulse` | `receiveStateHidePulse` | `string` (signal name) | `''` | Sets `show="false"` on a plain boolean false-to-true edge, matching `Ch5Common`. |
| `sendeventonshow` | `sendEventOnShow` | `string` (signal name) | `''` | Inherited from `Ch5LightBaseClass` |
| `debug` | `debug` | `boolean` | `false` | Inherited from `Ch5LightBaseClass` |
| `trace` | `trace` | `boolean` | `false` | Inherited from `Ch5LightBaseClass` |

Pulse handling lives in `Ch5LightBaseClass`; the toggle opts in through its own
`PROPERTY_SETTINGS`. Both pulse attributes carry boolean state-join and contract
metadata. Falling edges and repeated high values do not change visibility.
Pulses use the existing `show` handling, including all `noshowtype` modes and
`receiveStateShow` priority. Each pulse uses its own lazy `Ch5LightSignal` instance,
separate from the existing base signals. Its `subscribeBooleanPulse` method checks
the core signal's `prevValue`. Separate helpers keep bindings independent even
when they share a join, using the original name-only cleanup API. At most two
additional helpers are allocated, only when pulses are bound. The base holds no
core signal references or subscription keys. External removal releases both subscriptions; hiding via
`noshowtype="remove"` retains them so a later show pulse can reattach the toggle.

### Static constants

- `ELEMENT_NAME = 'ch5-light-toggle'`
- `PRIMARY_CSS_CLASS = 'ch5-light-toggle'`
- `HANDLE_SHAPES = ['circle', 'rectangle']`
- `SIZES = ['x-small', 'small', 'regular', 'large', 'x-large']`

### Static methods

- `registerCustomElement()` — idempotent `customElements.define(...)` guard.
- `observedAttributes` — merges `Ch5LightInputBaseClass.LIGHT_INPUT_OBSERVED_ATTRIBUTES`
  (which already contains `Ch5LightBaseClass.LIGHT_BASE_OBSERVED_ATTRIBUTES` plus
  `feedbackmode`, `signalvaluesynctimeout` and `disabled`) with this component's own
  `OBSERVED_ATTRIBUTES` (`label`, `labelon`, `labeloff`, `iconon`, `iconoff`, `value`,
  `receivestatevalue`, `receivestatescriptlabelhtml`, `sendeventonclick`,
  `receivestateshowpulse`, `receivestatehidepulse`, and the custom-class/style attributes).

### Instance methods

| Method | Returns | Notes |
|---|---|---|
| `toggleChecked()` | `void` | Flips `value`, updates dirty/clean state, and (in `direct` mode only) pulses the send signal and arms the revert timer. Always dispatches `change`. |
| `submit()` | `void` | `<ch5-form>` contract. In `submit` mode with a pending change: marks submitted, arms the revert timer and pulses the send signal. No-op otherwise. |
| `reset()` | `void` | `<ch5-form>` contract. Marks clean and restores the last feedback-confirmed value. |
| `getValue()` | `boolean` | Current toggle state; also used as the `detail.value` of the `dirty` / `clean` events. |
| `getDirty()` | `boolean` | `<ch5-form>` contract. Inherited. Always `false` unless `feedbackmode="submit"`. |
| `getValid()` | `boolean` | `<ch5-form>` contract. Inherited. Always `true` — a toggle has no invalid state. |

### Events

| Event | Detail | Bubbles | Notes |
|---|---|---|---|
| `change` | `{ value: boolean }` | ✅ | Dispatched on each user click, matching legacy `ch5-toggle`. Not fired for signal-driven changes or for the revert. |
| `dirty` | `{ value: boolean }` | ✅ | `feedbackmode="submit"` only. Fired when the value diverges from the confirmed one. Also runs an inline `ondirty` attribute. |
| `clean` | `{ value: boolean }` | ✅ | `feedbackmode="submit"` only. Fired on `reset()`, on a confirming feedback signal, and when a second click returns the value to the confirmed one. Also runs an inline `onclean` attribute. |

---

## 5. Lazy DOM creation (the "light" optimization)

### The problem with the old ch5-toggle

The old `ch5-toggle` component **always creates these 5 elements** in `createInternalHtml()`:

```html
<span class="ch5-toggle__label" hidden=""></span>
<i class="ch5-toggle__off-icon"></i>
<span class="ch5-toggle__off-label"></span>
<i class="ch5-toggle__on-icon"></i>
<span class="ch5-toggle__on-label"></span>
```

Even when the toggle has **no label, no icons, and no on/off text**, these 5
empty elements exist in the DOM. At 1000 instances, that's **5000 useless DOM
nodes** consuming memory and slowing down layout/rendering.

### The ch5-light-toggle solution

`ch5-light-toggle` uses **conditional creation**:

```ts
// Label element is created ONLY when the label attribute is set and non-empty
private handleLabel() {
    const hasContent = this.label && this.label.trim().length > 0;
    if (hasContent) {
        if (!this._elLabel) {
            this._elLabel = document.createElement('span');
            this._elLabel.classList.add(`${PRIMARY_CSS_CLASS}__label`);
            this._elBody.insertBefore(this._elLabel, this._elHandle);
        }
        this._elLabel.innerText = this.label;
    } else {
        // Remove the element if it exists and is now empty
        if (this._elLabel) {
            this._elLabel.remove();
            this._elLabel = null;
        }
    }
}
```

The same pattern applies to `iconOn`, `iconOff`, `labelOn` and `labelOff`. **All
are created lazily and destroyed when empty**, and all four are direct children
of the handle — there is no per-state wrapper element.

### DOM structure comparison

**Old ch5-toggle (always 5+ elements):**
```html
<ch5-toggle>
  <div class="ch5-toggle">
    <div>
      <span class="ch5-toggle__label" hidden=""></span>  <!-- ALWAYS exists -->
      <span class="ch5-toggle__handle">
        <div>  <!-- off container -->
          <i class="ch5-toggle__off-icon"></i>  <!-- ALWAYS exists -->
          <span class="ch5-toggle__off-label"></span>  <!-- ALWAYS exists -->
        </div>
        <div>  <!-- on container -->
          <i class="ch5-toggle__on-icon"></i>  <!-- ALWAYS exists -->
          <span class="ch5-toggle__on-label"></span>  <!-- ALWAYS exists -->
        </div>
        <a></a>  <!-- knob -->
      </span>
    </div>
  </div>
</ch5-toggle>
```

**New ch5-light-toggle (minimal DOM when no content):**
```html
<ch5-light-toggle>
  <!-- NO label element if label="" -->
  <span class="ch5-light-toggle__handle">
    <a class="ch5-light-toggle__knob"></a>  <!-- only the knob, always present -->
  </span>
</ch5-light-toggle>
```

**New ch5-light-toggle (full content, all elements present):**
```html
<ch5-light-toggle>
  <span class="ch5-light-toggle__label">Main Label</span>
  <span class="ch5-light-toggle__handle">
    <i class="ch5-light-toggle__off-icon fas fa-times"></i>
    <span class="ch5-light-toggle__off-label">OFF</span>
    <i class="ch5-light-toggle__on-icon fas fa-check"></i>
    <span class="ch5-light-toggle__on-label">ON</span>
    <a class="ch5-light-toggle__knob"></a>
  </span>
</ch5-light-toggle>
```

### Handle child ordering

Label and icon handlers append their elements when content is provided. CSS
`order` controls their visual sequence; there is no DOM-ordering helper. The
always-present knob is positioned absolutely and is outside the flex flow.
It is created using a local variable in `createInternalHtml()`, without a
persistent instance field. Which pair is visible is decided by the `checked`
state in CSS.

### Performance impact

| Scenario | Old ch5-toggle | ch5-light-toggle | DOM nodes saved |
|---|---|---|---|
| 1000 toggles, no labels/icons | 5000+ empty elements | 0 empty elements | **5000** |
| 1000 toggles, label only | 5000 (4 empty per) | 0 (only label) | **4000** |
| 1000 toggles, full content | Same | Same | 0 (all needed) |

**Takeaway:** The heavier the usage, the bigger the savings — but never a
penalty even when all content is present (lazy creation is one-time setup, not
per-render).

---

## 6. Signal wiring deep dive (`receivestatevalue` / `receivestatescriptlabelhtml` / `sendeventonclick`)
the same signal name twice is a no-op.

### 6.2 Why the setters use the old-value parameter

`handleReceiveStateValue` needs the **previous** signal name to unsubscribe it
before subscribing to the new one. `Ch5LightProperties.set()` **hands the old
value straight to `onChange` as a parameter** (see ch5-button.md §6.2 for the
full rationale):

```ts
private readonly _onReceiveStateValueChange =
    (oldSignalName: string) => this.handleReceiveStateValue(oldSignalName);

public set receiveStateValue(value: string) {
    this._ch5Properties.set<string>('receiveStateValue', value ?? '', this._onReceiveStateValueChange);
}
```

No `_pendingOld*` field, no per-call closure — these setters are identical in
shape and cost to `value` (see §8.3).

### 6.3 Subscribe / unsubscribe lifecycle

Key lifecycle guarantees:

- **`connectedCallback`** unconditionally calls `subscribeReceiveStateValue()`
  every time (first connect *and* every reconnect). It's a no-op if the name is
  empty or already subscribed (`Ch5LightSignal.isSubscribedTo`), so this is safe
  to call repeatedly.
- **`disconnectedCallback`** calls `clearSignalSubscription(...)` for the signal
  name, releasing the underlying `Ch5Signal` subscription. The signal **name** is
  preserved (it lives in `_ch5Properties`, untouched by disconnect), so a later
  reconnect transparently re-subscribes.
- **No leak**: `Ch5LightSignal.unsubscribe()` → `Ch5Signal.unsubscribe(subKey)`
  calls the real rxjs `Subscription.unsubscribe()` and deletes the map entry —
  the closure capturing `this` is fully released, so a disconnected instance is
  not kept alive by the signal bus.
- `_signals` (the `Ch5LightSignal` instance) is created **lazily** — toggles that
  never set a `receivestate*` or `sendevent*` attribute never allocate it.

### 6.4 Applying a signal value

`applySignalValue(value)` is the `onValue` callback passed to `subscribeSignal`.
It mirrors legacy's `receiveStateValue` feedback path:

- `_ch5Properties.set<boolean>('value', value, this._onValueChange)` — updates
  the store directly, bypassing the public setter's static-write guard while
  still running `handleValue()`.
- `_cleanValue = value` — the signal is authoritative, so this becomes the
  confirmed value.
- `clearValueSyncTimer()` — feedback arrived, so any pending revert is cancelled.
- `handleValue()` — reflects `checked` and `aria-checked`.

**Label priority.** `applySignalScriptLabelHtml(value)` writes into the **same**
`label` slot rather than a separate element, matching legacy's
`setForSignalResponse("label", ...)`. The `label` setter returns early while a
`receivestatescriptlabelhtml` name is set, so the signal always wins. When the
signal binding is cleared, the current static `label` attribute is reapplied.
Both paths render through `innerHTML` (legacy `handleLabel()` does the same),
after passing through `decodeInnerHTMLForAttribute()`.

### 6.5 The send signal — `sendEventOnClick`

`sendEventOnClick` is a **send** (outbound) signal. Legacy
`handleSendEventOnClick()` publishes a **momentary pulse** — `true` immediately
followed by `false` — and does *not* send the resulting toggle state:

```ts
signals.sendBoolean(signalName, true);
signals.sendBoolean(signalName, false);
```

**Interaction model.** Legacy binds a plain `click` listener on the host in
`attachEventListeners()`. This component does the same via a cached `_onClick`
class field (created ONCE per instance — same rationale as `_onValueChange`,
§8.1), attached in `connectedCallback` and removed in `disconnectedCallback`,
with a `_clickWired` flag keeping it idempotent across reconnects. There is **no**
`Ch5LightPressable`, no `pressed` attribute and no `press`/`release` events —
legacy `ch5-toggle` has none of those.

On click the component runs legacy's `toggleChecked()` sequence: flip `value` →
update the dirty/clean bookkeeping → (in `direct` mode) pulse the send signal and
arm the revert timer → dispatch a bubbling `change` event carrying `{ value }`.
In `feedbackmode="submit"` the middle step is skipped: the new value is held
locally and only published when an enclosing `<ch5-form>` calls `submit()`.

**Disabled.** Styling is still handled entirely in CSS, exactly as `ch5-button`
does it. The theme sets `pointer-events: none` for
`[disabled]:not([disabled="false" i]):not([data-signal-enable])` and for
`[data-signal-enable="false"]`, so pointer clicks never reach a disabled toggle.
Because the toggle is now keyboard-focusable, two thin JS guards were added on
top of the CSS: `Ch5LightInputBaseClass` observes `disabled` (and
`data-signal-enable`) purely to drop `tabindex` and `blur()` the host, and
`handleClick()` early-returns via `isInputDisabled()` so a synthetic or
keyboard-originated activation cannot flip a disabled toggle. This matches heavy
`ch5-toggle`, which has the same guard.

**ARIA / focus.** `handleValue()` writes `aria-checked` alongside the `checked`
reflection, since `role="switch"` is invalid without its state. The toggle has no
native inner control (`ch5-button` gets focus and keyboard behaviour free from its
inner `<button>`), so `Ch5LightInputBaseClass` makes the **host** the focus target:
it sets `tabindex="0"` when enabled, removes it and calls `blur()` when disabled,
and never touches an author-supplied `tabindex`. Standard `focus` / `blur` events
therefore fire from the host natively — no listeners, no re-dispatch, nothing
allocated per instance.

No theme change was needed for this. Legacy `ch5-toggle` is focusable in exactly
the same way and suppresses the ring with `ch5-toggle:focus { outline: none; }`;
the light toggle's existing `outline: none` / `:focus-visible { outline: none }`
in `_light-toggle-default.scss` already matches that, so the CH5ThemeEditor repo
carries **zero** diff for this feature.

### 6.6 Value sync (the 1500 ms spring-back)

Legacy tracks a `cleanValue` (last value confirmed by feedback, seeded from the
initial attribute at connect) and a `dirtyValue` (whatever the value currently
is). `setDirtyHandler()` schedules `valueSync()` after
`signalValueSyncTimeout` ms; `valueSync()` reverts to `cleanValue` when the two
diverge. This component reproduces that exactly — the state fields
(`_cleanValue`, `_dirtyValue`, `_dirty`, `_clean`) and the timer
(`armValueSyncTimer()` / `clearValueSyncTimer()`) now live in
`Ch5LightInputBaseClass`, and the toggle only supplies the abstract
`valueSync()` body.

Consequences, all matching legacy:

- With **no** `receivestatevalue` bound, clicking shows the new state for
  `signalvaluesynctimeout` ms and then springs back. This is intentional — the
  control panel is expected to confirm the change over a feedback join.
- With `receivestatevalue` bound, clicks still update the visible value
  optimistically. Feedback arriving before the timeout updates `_cleanValue`,
  clears the dirty flag and cancels the timer, so the new state sticks; without
  feedback, the value reverts to the last confirmed state.
- With `feedbackmode="submit"` **no** timer is armed on click at all — the value
  simply stays dirty until `submit()` (which arms it) or `reset()`.
- `<ch5-light-toggle value="true">` still starts ON: `attributeChangedCallback`
  runs before `connectedCallback` on upgrade, and `connectedCallback` then seeds
  `_cleanValue = true`. A click turns it OFF and it springs back ON.

### 6.7 Form integration (`feedbackmode`, `submit()` / `reset()`, dirty/clean)

`<ch5-form>` does **not** use `instanceof` — its contract is entirely duck-typed
(see [ch5-form.ts](../ch5-form/ch5-form.ts)): it collects
`querySelectorAll("[feedbackmode='submit']")` and then calls `submit()`,
`reset()`, `getDirty()` and `getValid()` on whatever it finds. That is why
`ch5-light-toggle` did **not** need a port of the heavy `Ch5CommonInput`; it only
needed those four methods plus the `feedbackmode` attribute. The shared parts
live in `Ch5LightInputBaseClass` so the next light input gets them for free.

The two modes:

| | `feedbackmode="direct"` (default) | `feedbackmode="submit"` |
|---|---|---|
| On click | pulses `sendeventonclick`, arms the revert timer | value held locally; nothing published, no timer |
| `dirty` / `clean` events | never fired | fired as the value diverges from / returns to the confirmed value |
| `getDirty()` | always `false` | `true` while a change is pending |
| `submit()` | no-op | publishes the pending value and arms the revert timer |
| `reset()` | restores `_cleanValue`, marks clean | restores `_cleanValue`, marks clean |

**Backward compatibility.** `feedbackMode` defaults to `'direct'`, and in that
mode `toggleChecked()` reduces to exactly the previous code path — the only
addition is two boolean assignments of dirty/clean bookkeeping, and
`notifyInputState()` returns immediately before allocating anything when the mode
is not `submit`. Existing markup behaves identically.

---

## 7. Rendering pipeline (value / handleshape)

### 7.1 DOM shape

```
<ch5-light-toggle class="ch5-light-toggle"
                  handleshape="circle|rectangle"?
                  size="x-small|small|regular|large|x-large"?
                  checked?
                  aria-checked="true|false"
                  role="switch">
  <span class="ch5-light-toggle__label"></span>        <!-- lazy -->
  <span class="ch5-light-toggle__handle">
    <i    class="ch5-light-toggle__off-icon"></i>      <!-- lazy -->
    <span class="ch5-light-toggle__off-label"></span>  <!-- lazy -->
    <i    class="ch5-light-toggle__on-icon"></i>       <!-- lazy -->
    <span class="ch5-light-toggle__on-label"></span>   <!-- lazy -->
    <a    class="ch5-light-toggle__knob"></a>          <!-- always -->
  </span>
</ch5-light-toggle>
```

- `handleshape` and `size` are styled purely via CSS attribute selectors (no JS).
- `value` is reflected as the **`checked`** attribute (presence = ON) plus
  `aria-checked`. The theme styles `[checked]` / `:not([checked])`; it must never
  style `[value]`, which is author input only and is never written back.
- Handle children are appended in whatever order their attributes arrive; the
  visual sequence is fixed by `order: 0..3` in `_light-toggle-content.scss`. The
  knob is `position: absolute`, so it is out of flex flow and needs no ordering.
  There is deliberately **no** DOM-ordering logic in the TypeScript.

### 7.2 Lazy creation, cached references

`_elLabel`, `_elIconOn`, `_elIconOff`, `_elLabelOn`, `_elLabelOff` are created
**lazily** (only when their attribute actually has content) and **cached** as
instance fields, then reused on subsequent updates — never destroyed and
recreated on every attribute change. The handle and knob DOM elements are always
present, but only `_elHandle` needs a cached reference. The component host is
used directly instead of storing an `_elContainer` alias.
`createInternalHtml()` itself only runs **once**, guarded by
`_isInitialized`, on the very first `connectedCallback`.

### 7.3 Disconnect/reconnect durability

On disconnect, the internal toggle subtree is **not** torn down — it stays cached
so a reconnect can reattach the same DOM. This avoids GC churn on rapid
connect/disconnect cycles.

---

## 8. Performance & GC rules — **mandatory at 1000+ instances**

These rules are **not optional**. They are the reason this component can run at
1000+ simultaneous instances without browser slowdown. Violating any of them
defeats the entire point of the "light" family. Every change to this component
**must** preserve these invariants.

### 8.1 Every `onChange` callback is a cached `private readonly` class field

**Rule:** Never inline an arrow function at the `_ch5Properties.set(...)` call
site. Always create a cached `private readonly` field for every `onChange` callback.

**Why:** JavaScript evaluates the arrow argument **before** `set()`'s equality
short-circuit, so an inline arrow like this:

```ts
// BAD: allocates a new closure on EVERY call, even no-op sets
this._ch5Properties.set<boolean>('value', value, () => this.handleValue());
```

allocates a new closure on **every setter call**, including no-op sets (same
value). At 1000 instances receiving fast-changing signals, this is 1000+ closures
allocated per tick, overwhelming the GC.

**Correct pattern:**

```ts
// Class field: allocated ONCE per instance
private readonly _onValueChange = () => this.handleValue();

public set value(val: boolean) {
    this._ch5Properties.set<boolean>('value', val, this._onValueChange);
}
```

The equality check now short-circuits **before** the callback is ever touched,
so redundant writes allocate nothing.

### 8.2 Every signal `onValue` callback is also a cached class field

**Rule:** Never inline an arrow function at the `subscribeSignal(...)` call site.
Always create a cached `private readonly` field for every `onValue` callback.

**Why:** `subscribeReceiveStateValue()` runs on **every connect/reconnect**, so
an inline arrow there re-allocates repeatedly (once per reconnect, not once per
instance). Same problem as §8.1, different call site.

**Correct pattern:**

```ts
// Class field: allocated ONCE per instance
private readonly _onSignalValueValue = (value: boolean) => this.applySignalValue(value);

private subscribeReceiveStateValue(): void {
    this.subscribeSignal<boolean>(
        this.receiveStateValue,
        'boolean',
        this._onSignalValueValue
    );
}
```

### 8.3 Receive-signal name-change callbacks use the parameter

**Rule:** `handleReceiveStateValue` (and any similar name-change handler) must
accept the **old signal name as a parameter** from `_ch5Properties.set()`. Do
**not** shadow it in a per-call closure or a `_pendingOld*` field.

**Why:** The store hands the old value straight to `onChange`, so there's no
need to capture it separately. An inline arrow or extra field is wasted allocation.

**Correct pattern:**

```ts
private readonly _onReceiveStateValueChange = (oldSignalName: string) => this.handleReceiveStateValue(oldSignalName);

private handleReceiveStateValue(oldSignalName: string): void {
    this.clearSignalSubscription(oldSignalName);  // unsubscribe the OLD name
    // ... then subscribe the NEW name
}
```

### 8.4 `PROPERTY_SETTINGS` is a static field

**Rule:** Never inline the `PROPERTY_SETTINGS` array literal in the constructor.
Always hoist it to a `private static readonly` field.

**Why:** At 1000 instances, an inline literal allocates 1000 arrays + 1000 ×
(number of properties) object literals. A static field shares one array across
all instances.

**Correct pattern:**

```ts
private static readonly PROPERTY_SETTINGS: ICh5LightPropertySettings[] = [
    { name: 'value', default: false, type: 'boolean' },
    { name: 'receiveStateValue', default: '', type: 'string', contractName: true },
    { name: 'sendEventOnClick', default: '', type: 'string', contractName: true }
];

public constructor() {
    super();
    this._ch5Properties.add(Ch5LightToggle.PROPERTY_SETTINGS);  // reads, never retains
}
```

### 8.5 Lazy allocation of opt-in machinery

**Rule:** `_signals` (`Ch5LightSignal`) is created with `(this._signals ??= new Ch5LightSignal())`
only on first signal use. Optional inner DOM (`_elLabel`, `_elIconOn`,
`_elIconOff`, `_elLabelOn`, `_elLabelOff`) is created lazily and **cached**,
updated in place — never recreated per attribute
change. `createInternalHtml()` runs once, guarded by `_isInitialized`.

**Why:** Signal-free toggles pay zero for signal machinery; simple toggles don't
pay for complex DOM until needed.

### 8.6 No leaks

**Rule:** Every subscription and every event listener created is released in
`disconnectedCallback`; signal *names* stay in the store so reconnect re-subscribes.

**Why:** A disconnected instance left in a subscription map is kept alive by the
closure capturing `this`, preventing GC. The light family must be GC-safe on
disconnect.

**Correct pattern:**

```ts
public disconnectedCallback() {
    this.clearSignalSubscription(this.receiveStateValue);              // releases rxjs subscription
    this.clearSignalSubscription(this.receiveStateScriptLabelHtml);
    this.removeEventListener('click', this._onClick);                  // guarded by _clickWired
    super.disconnectedCallback();                                      // base cancels the pending revert timer
}
```

---

## 9. Extension playbook (how to safely add a new attribute)

If you need to add a new attribute to this component, **classify it first**
(§4 of ch5-button.md):

1. **Base-provided** — already inherited from `Ch5LightBaseClass` or, for
   form-input concerns (`feedbackmode`, `signalvaluesynctimeout`, dirty/clean,
   focusability), from `Ch5LightInputBaseClass`; do nothing. If the concern is
   shared by *every* light form input, add it to `Ch5LightInputBaseClass` rather
   than to this component — and never to `Ch5LightBaseClass`, which non-input
   components like `ch5-button` also pay for.
2. **Pure-CSS (static)** — add to `HANDLE_SHAPES` (or create a new enum); styled
   by theme SCSS only; **not** observed, **no** store entry, **no** JS.
3. **JS-rendered** — add to `OBSERVED_ATTRIBUTES` + `PROPERTY_SETTINGS` + cached
   `_onChange` callback + getter/setter + `attributeChangedCallback` case +
   `handle*()` method that lazily creates & updates cached DOM refs.
4. **Receive signal** — follows (3) + adds `contractName: true` to settings +
   cached `_onReceiveState*Change` / `_onSignal*Value` + `subscribeReceiveState*()`
   + `handleReceiveState*(oldName)` + `applySignal*(value)`. **Shadow-channel
   pattern** (separate `data-signal-*` attribute) if the target is pure-CSS;
   **write-through pattern** (writes the same slot as the static attribute) if
   the target is JS-rendered.
5. **Send signal** — follows (3) + adds `contractName: true` + opt-in listeners
   attached only when set, cached handler fields, torn down on disconnect. Use
   `sendBoolean` for plain digitals, `sendRepeatDigital` for repeat-digital.

---

## 10. Verification checklist (run before declaring done)

1. `tsc -p tsconfig.umd.json` — no new type errors.
2. `npm run lint` — no new lint errors.
3. `npm run test:mocha` — existing tests still pass.
4. **Static analysis of §8 rules**:
   - All `onChange` callbacks are cached class fields (not inline arrows).
   - All signal `onValue` callbacks are cached class fields.
   - `PROPERTY_SETTINGS` is a static field.
   - `_signals` is created lazily (`??=`).
   - Every subscription / listener is released in `disconnectedCallback`.

---

## 11. Change log

- **2026-08-28** — Initial creation. Minimal functional toggle with `handleshape`
  (pure-CSS), `value` (JS-rendered), `receivestatevalue` (shadow-channel signal),
  and `sendeventonclick` (send signal). Follows the `ch5-button` reference
  implementation pattern at 1000-instance scale.
- **2026-09-04** — Added form-input support. Introduced
  [Ch5LightInputBaseClass](../ch5-light-base/ch5-light-input-base-class.ts) (the
  light counterpart of `Ch5CommonInput`) and re-parented `Ch5LightToggle` onto
  it. New: `feedbackmode`, `submit()` / `reset()` / `getDirty()` / `getValid()` /
  `getValue()`, bubbling `dirty` / `clean` events with inline `ondirty` /
  `onclean` handlers, and host focusability (`tabindex` + `blur()` on disable).
  Moved `signalvaluesynctimeout`, `DEFAULT_VALUE_SYNC_TIMEOUT`, the value-sync
  timer and the `_cleanValue` / `_dirtyValue` state out of this component into
  the new base. `direct` mode behavior is unchanged.
