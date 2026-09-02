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
| `value` (on/off state) | ✅ | `checked` attribute + `aria-checked` |
| `handleshape` (circle/rectangle) | ✅ | Pure-CSS (styled via `[handleshape]` selector, no JS) |
| `size` (x-small → x-large) | ✅ | Pure-CSS (styled via `[size]` selector, no JS) |
| `label` | ✅ | **Lazy DOM**: element created only when content is set |
| `labelOn` / `labelOff` | ✅ | **Lazy DOM**: element created only when content is set |
| `iconOn` / `iconOff` | ✅ | **Lazy DOM**: element created only when content is set |
| `receivestatevalue` (signal → value) | ✅ | Boolean signal with write-through |
| `receivestatescriptlabelhtml` (signal → label HTML) | ✅ | String signal, rendered via `innerHTML` |
| `sendeventonclick` (momentary pulse on release) | ✅ | Via `Ch5LightPressable` |
| `signalvaluesynctimeout` (direct-mode revert) | ✅ | Reverts to last signal-confirmed value |
| `change` event (`detail: { value }`, bubbles) | ✅ | Dispatched on release |
| `show` / `noshowtype` / `disabled` | ✅ | Via `Ch5LightBaseClass` |
| `feedbackmode="submit"`, `submit()` / `reset()`, `dirty` / `clean` events | ❌ | Out of scope (use `ch5-toggle` if needed) |
| `orientation` | ❌ | Out of scope |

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
    Ch5LightBaseClass --> Ch5LightToggle
    Ch5LightProperties -. "owned by (1 instance)" .-> Ch5LightBaseClass
    Ch5LightSignal -. "owned lazily (0..1 instance)" .-> Ch5LightToggle
    Ch5LightPressable -. "owned lazily (0..1 instance)" .-> Ch5LightToggle
```

- **[Ch5LightBaseClass](../ch5-light-base/ch5-light-base-class.ts)** — abstract
  base for the whole "light" family. Extends `HTMLElement` directly (no
  `Ch5Common`). Owns the `Ch5LightProperties` store and handles `show` /
  `noshowtype`, `receivestateenable`, `receivestateshow`, `sendeventonshow`,
  `disabled` (the only attributes common to every light component).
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
- **[Ch5LightPressable](../ch5-light-base/ch5-light-pressable.ts)** — shared
  press/release behavior helper. Handles `pressed` attribute, bubbling
  `press`/`release` events, and inline `onpress`/`onrelease` handlers (eval'd
  on interaction). Created lazily on first connect.
- **Ch5LightToggle** — this component. Owns its own DOM (with lazy creation
  for optional elements) and wires the signals and press behavior.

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
| [../ch5-light-base/ch5-light-properties.ts](../ch5-light-base/ch5-light-properties.ts) | Shared property store (get/set/add, change-detection only) |
| [../ch5-light-base/ch5-light-signal.ts](../ch5-light-base/ch5-light-signal.ts) | Shared signal subscribe/unsubscribe helper |
| `_light-toggle.scss` *(theme repo — not in this workspace)* | CSS for track, handle, animations, and `handleshape` variants |

---

## 4. Public API

### Attributes / properties

| Attribute (lowercase) | Property (camelCase) | Type | Default | Notes |
|---|---|---|---|---|
| `value` | `value` | `boolean` | `false` | Toggle state. Reflected as the `checked` attribute (present = on) + `aria-checked`, matching legacy `ch5-toggle`. The `value` attribute itself is never written back. |
| `label` | `label` | `string` | `''` | Main label text above/beside toggle. **LAZY**: element created only when set. |
| `labelon` | `labelOn` | `string` | `''` | Text inside toggle when ON (e.g., "ON", "I"). **LAZY**: element created only when set. |
| `labeloff` | `labelOff` | `string` | `''` | Text inside toggle when OFF (e.g., "OFF", "O"). **LAZY**: element created only when set. |
| `iconon` | `iconOn` | `string` (classes) | `''` | Icon class(es) inside toggle when ON (e.g., "fas fa-check"). **LAZY**: element created only when set. |
| `iconoff` | `iconOff` | `string` (classes) | `''` | Icon class(es) inside toggle when OFF (e.g., "fas fa-times"). **LAZY**: element created only when set. |
| `handleshape` | *(none — static attribute, CSS-only)* | enum | `circle` | One of `'circle'`, `'rectangle'`. Any unrecognized value falls back to `circle`. **Pure-CSS**: styled via `[handleshape]` selector, no JS. |
| `size` | *(none — static attribute, CSS-only)* | enum | `regular` | One of `'x-small'`, `'small'`, `'regular'`, `'large'`, `'x-large'`. **Pure-CSS**: styled via `[size]` selector, no JS. |
| `receivestatevalue` | `receiveStateValue` | `string` (signal name) | `''` | Boolean signal driving toggle value. Write-through to `value`; also sets the revert baseline and cancels the sync timer. |
| `receivestatescriptlabelhtml` | `receiveStateScriptLabelHtml` | `string` (signal name) | `''` | String signal driving the main label **as HTML**. Writes into the `scriptLabelHtml` slot and outranks the static `label`. |
| *(none — runtime slot)* | `scriptLabelHtml` | `string` | `''` | Holds the value delivered by `receivestatescriptlabelhtml`. Rendered via `innerHTML`; not an author attribute. |
| `signalvaluesynctimeout` | `signalValueSyncTimeout` | `number` (ms) | `1500` | How long to wait for `receivestatevalue` to confirm a press before reverting. Ignored when no `receivestatevalue` is set. |
| `sendeventonclick` | `sendEventOnClick` | `string` (signal name) | `''` | **Send** signal. Publishes a **momentary pulse** (`true` then `false`) on each release — matches legacy `ch5-toggle`. |
| `show` | `show` | `boolean` | `true` | Inherited from `Ch5LightBaseClass` |
| `noshowtype` | `noshowType` | `'display'\|'visibility'\|'remove'` | `'display'` | Inherited from `Ch5LightBaseClass` |
| `disabled` | *(none)* | boolean | — | **Not handled in JS at all** — styled entirely via CSS `[disabled]` |
| `receivestateenable` | `receiveStateEnable` | `string` (signal name) | `''` | Inherited from `Ch5LightBaseClass` |
| `receivestateshow` | `receiveStateShow` | `string` (signal name) | `''` | Inherited from `Ch5LightBaseClass` |
| `sendeventonshow` | `sendEventOnShow` | `string` (signal name) | `''` | Inherited from `Ch5LightBaseClass` |
| `debug` | `debug` | `boolean` | `false` | Inherited from `Ch5LightBaseClass` |
| `trace` | `trace` | `boolean` | `false` | Inherited from `Ch5LightBaseClass` |

### Static constants

- `ELEMENT_NAME = 'ch5-light-toggle'`
- `PRIMARY_CSS_CLASS = 'ch5-light-toggle'`
- `HANDLE_SHAPES = ['circle', 'rectangle']`
- `SIZES = ['x-small', 'small', 'regular', 'large', 'x-large']`

### Static methods

- `registerCustomElement()` — idempotent `customElements.define(...)` guard.
- `observedAttributes` — merges `Ch5LightBaseClass.LIGHT_BASE_OBSERVED_ATTRIBUTES`
  with this component's own `OBSERVED_ATTRIBUTES` (`label`, `scriptlabelhtml`, `labelon`,
  `labeloff`, `iconon`, `iconoff`, `value`, `signalvaluesynctimeout`, `receivestatevalue`,
  `receivestatescriptlabelhtml`, `sendeventonclick`).

### Events

| Event | Detail | Bubbles | When |
|---|---|---|---|
| `change` | `{ value: boolean }` | ✅ | On release, after the value flips and the click pulse is sent. Matches legacy `ch5-toggle`. |
| `press` / `release` | — | ✅ | From `Ch5LightPressable`. |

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

Each handle child is created lazily and independently, so the DOM order depends
on which attributes happen to be set first. The visual order — icon-off,
label-off, icon-on, label-on — is therefore fixed in CSS with the `order`
property on the `inline-flex` handle, not in JS:

```scss
.ch5-light-toggle__off-icon  { order: 0; }
.ch5-light-toggle__off-label { order: 1; }
.ch5-light-toggle__on-icon   { order: 2; }
.ch5-light-toggle__on-label  { order: 3; }
```

This mirrors `ch5-button`, which places its icon relative to its label the same
way (`_button-icon-position.scss`), leaving the TS side to plain `appendChild`.
The knob is `position: absolute`, so it is out of flow and its DOM position is
irrelevant. Which pair is visible is decided purely in CSS from the `value`
state, so removing an element never needs a wrapper cleanup pass.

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
It **write-throughs into the shared `value` slot** (`this.value = value`), exactly
as `ch5-button`'s `applySignalLabel` writes into its `label` slot:

- There is **no** `data-signal-value` shadow channel. `value` is not a pure-CSS
  attribute — a press mutates it too — so both writers share one slot and the last
  writer wins. A press updates optimistically; §6.6 covers what happens if the
  control system never confirms it.
- Going through the setter (not `setValue`) keeps the store's equality check in
  play, so a signal that republishes an unchanged value performs **no** DOM write.
  At 1000 instances on a chatty join this is the difference between zero and 1000
  `setAttribute` calls per tick.
- `handleValue()` then reflects the state as the `checked` attribute (present = on)
  plus `aria-checked`, matching legacy `ch5-toggle`. The author's `value` attribute
  is never written back, so an untouched toggle carries no `value` in the DOM.
  `checked` is not observed, so the reflection cannot re-enter
  `attributeChangedCallback` at all.
- The arriving value is also the **confirmed** state, so `applySignalValue` records
  it as the revert baseline (`_cleanValue`) and cancels any in-flight sync timer.

`applySignalScriptLabelHtml` follows the same write-through rule, but into the
dedicated `scriptLabelHtml` slot rather than `label` — the two label sources are
kept separate so that clearing the signal restores the static `label`.
`handleLabel()` resolves the priority (matching legacy `ch5-toggle`, which routes
`receivestatescriptlabelhtml` through the label slot as HTML):

```
receivestatescriptlabelhtml set?  → render scriptLabelHtml via innerHTML
otherwise                         → render label via textContent
neither has content               → destroy the label element
```

The HTML path runs through a private `decodeInnerHTMLForAttribute()` — the same
helper `ch5-button` / `ch5-advance-button` / `ch5-text` each carry — which
un-escapes the entity set the legacy components allowed.

### 6.5 The send signal — `sendEventOnClick`

`sendEventOnClick` is a **send** (outbound) signal: on user interaction the toggle
*publishes* rather than consumes. It is a **momentary pulse**, matching legacy
`ch5-toggle.handleSendEventOnClick()`:

- release → flip the value → `sendBoolean(name, true)` then `sendBoolean(name, false)`

Note it does **not** send the new toggle state. The join is a button-press style
pulse; the resulting state comes back from the control system over
`receivestatevalue`. (This is the one place where the toggle deliberately differs
from `ch5-button`, which uses `sendRepeatDigital`.)

**Zero-cost when absent (opt-in).** There is no separate click listener: the send
is driven by the shared `Ch5LightPressable`'s `onChange` (`_onPressedChange`, a
cached class field), so no extra listener is attached per instance. The signal
helper is created lazily at the send site with
`(this._signals ??= new Ch5LightSignal())`, so a **send-only** toggle (no
`receivestate*` attribute) still allocates it and still sends. Because `disabled`
is CSS `pointer-events: none` on the host, a disabled toggle never receives a
pointer event, so nothing is published while disabled — no JS guard needed.

The same release also dispatches a bubbling `change` CustomEvent with
`detail: { value }`, matching legacy `ch5-toggle._dispatchEvents()`.

### 6.6 Direct-mode value sync (`signalvaluesynctimeout`)

A press flips `value` **optimistically** — the UI reacts immediately rather than
waiting for a round trip. Legacy `ch5-toggle` guards that optimism with a revert
timer, and this component reproduces it exactly:

1. On release, `armValueSyncTimer()` starts a `setTimeout` for
   `signalValueSyncTimeout` ms (default **1500**, same as legacy).
2. If `receivestatevalue` delivers a value first, `applySignalValue` records it as
   `_cleanValue` and cancels the timer — the press was confirmed.
3. If the timer fires, `valueSync()` restores `_cleanValue`, undoing the
   unconfirmed press.

`_cleanValue` is seeded from the current `value` in `connectedCallback`, and the
timer is cleared in `disconnectedCallback` so a detached toggle runs no timer.

**Consequence for a signal-free toggle (intentional).** With no `receivestatevalue`
nothing ever updates `_cleanValue`, so a click shows the ON state for 1500 ms and
then springs back to the connect-time state. This is exactly what legacy does: the
toggle is a *request* to the control system, and it only latches once the control
system echoes the new state back.

The submit half of legacy's `feedbackmode` — `feedbackmode="submit"`,
`submit()` / `reset()`, `getDirty()` / `setDirty()` / `setClean()`, and the
`dirty` / `clean` events with their `ondirty` / `onclean` inline handlers — is
**not** implemented; it belongs to the `ch5-form` contract, which the light family
does not participate in.

---

## 7. Rendering pipeline (value / handleshape)

### 7.1 DOM shape

```
<ch5-light-toggle class="ch5-light-toggle"
                  handleshape="circle|rectangle"?
                  size="x-small|small|regular|large|x-large"?
                  value="true|false"
                  aria-checked="true|false"
                  role="switch"
                  tabindex="0">
  <span class="ch5-light-toggle__label">?</span>
  <span class="ch5-light-toggle__handle">
    <i class="ch5-light-toggle__off-icon"></i>?
    <span class="ch5-light-toggle__off-label"></span>?
    <i class="ch5-light-toggle__on-icon"></i>?
    <span class="ch5-light-toggle__on-label"></span>?
    <a class="ch5-light-toggle__knob"></a>
  </span>
</ch5-light-toggle>
```

Elements marked `?` exist only when their attribute is set. The on/off state is
reflected as the `checked` attribute on the host (present = on), which is what the
theme selectors match (`ch5-light-toggle[checked]` / `:not([checked])`). The
author's `value` attribute is never written back, so an untouched toggle carries
no state attribute at all — matching legacy `ch5-toggle`.

- `handleshape` and `size` are styled purely via CSS attribute selectors (no JS).
- `value` drives `aria-checked` and the `checked` attribute on the host; there is
  no `--on` / `--off` class and no `data-signal-value` channel (a press and the
  `receivestatevalue` signal share the one `value` slot — see §6.4).

### 7.2 Lazy creation, cached references

`_elToggle`, `_elTrack`, `_elHandle` are created **lazily** (only when first
needed) and **cached** as instance fields, then reused on subsequent updates —
never destroyed and recreated on every attribute change. `createInternalHtml()`
itself only runs **once**, guarded by `_isInitialized`, on the very first
`connectedCallback`.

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
only on first signal use. `Ch5LightPressable` is likewise allocated on first
connect and then **reused** across reconnects (`wirePressable` / `unwirePressable`
attach and detach its listeners without discarding the object). Optional inner DOM
(`_elLabel`, `_elIconOn`, `_elLabelOn`, `_elIconOff`, `_elLabelOff`) is created
lazily and **cached**, updated in place — never recreated per attribute change.
`createInternalHtml()` runs once, guarded by `_isInitialized`. The value-sync
timer is only armed when `receivestatevalue` is set.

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
    this.clearSignalSubscription(this.receiveStateValue);            // releases rxjs subscription
    this.clearSignalSubscription(this.receiveStateScriptLabelHtml);  // releases rxjs subscription
    this.clearValueSyncTimer();                                      // drops the pending revert
    this.unwirePressable();                                          // detaches pointer listeners
    super.disconnectedCallback();
}
```

---

## 9. Extension playbook (how to safely add a new attribute)

If you need to add a new attribute to this component, **classify it first**
(§4 of ch5-button.md):

1. **Base-provided** — already inherited from `Ch5LightBaseClass`; do nothing.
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
- **Legacy parity pass** — aligned runtime behavior with `ch5-toggle` while keeping
  the `ch5-button` code structure:
  - `sendeventonclick` now sends a **momentary pulse** (`true` then `false`)
    instead of the new toggle state.
  - Added the bubbling `change` event (`detail: { value }`).
  - Added direct-mode value sync (`signalvaluesynctimeout`, default 1500): a press
    without a confirming `receivestatevalue` springs back after the timeout, as in
    legacy.
  - State is reflected as the `checked` attribute (legacy's contract) instead of
    `value="true"`, so an untouched toggle has no state attribute in the DOM.
  - Replaced the invented `receivestatelabel` with legacy's
    `receivestatescriptlabelhtml`, rendered via `innerHTML` through a private
    `decodeInnerHTMLForAttribute()` helper (mirroring `ch5-button`'s).
  - Intentionally **not** ported: `feedbackmode="submit"` / form contract,
    `orientation`.
