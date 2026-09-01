# Ch5-Light-Toggle Implementation Learnings

## **Core Principles:**

### **1. ALWAYS Verify Against Actual Source Code**
❌ **Never assume, guess, or infer values**
- Don't assume `min-width: 80px` means that's the actual width
- Don't guess border-radius, colors, or dimensions
- Don't extrapolate from incomplete information

✅ **Always read the actual files:**
- Theme variable definitions in `CH5ThemeEditor/src/ch5-core/themes/mixins/_light-mixin.scss`
- Old component SCSS in `CH5ThemeEditor/src/ch5-<name>/scss/`
- Old component TypeScript for **understanding behavior** (NOT for copying DOM structure)

### **2. Theme Files Are the Source of Truth for Dimensions**
The **actual default values** live in theme mixins, NOT in CSS:
```scss
// ❌ WRONG - assuming from CSS
.ch5-toggle__handle {
  min-width: 80px;  // Just minimum, not actual!
}

// ✅ CORRECT - reading from theme
--theme-ch5-toggle--handle-width-regular: 100px;  // Actual value!
--theme-ch5-toggle--handle-height-regular: 33px;
```

**Always check theme files FIRST** before setting any dimension values.

### **3. 🚨 CRITICAL: DOM Structure Should Be OPTIMIZED, Not Copied**

**The whole point of "light" components is PERFORMANCE through fewer DOM nodes.**

❌ **Don't copy old component's DOM structure**
```typescript
// Old ch5-toggle creates ALL elements upfront
createInternalHtml() {
  this._elHandle = document.createElement('div');
  this._elKnob = document.createElement('a');
  this._elOffContainer = document.createElement('div');
  this._elOnContainer = document.createElement('div');
  this._elOffLabel = document.createElement('span');
  this._elOnLabel = document.createElement('span');
  // ... always creates 6+ elements even if not needed
}
```

✅ **Optimize with lazy DOM creation**
```typescript
// Light component: create elements ONLY when needed
handleLabelOff() {
  if (!this.labeloff) {
    // Remove elements when empty
    if (this._elOffContainer) {
      this._elOffContainer.remove();
      this._elOffContainer = null;
    }
    return;
  }
  
  // Create only when content exists
  if (!this._elOffContainer) {
    this._elOffContainer = document.createElement('div');
    // ... add to DOM
  }
}
```

**Impact:** 1000 toggles without labels = **5000 fewer DOM nodes** (5 nodes saved per instance).

✅ **Analyze old DOM and improve:**
1. Identify which elements are always needed vs. optional
2. Implement lazy creation for optional elements
3. Clean up when content is removed
4. Document the savings in the component's `.md` file

**Key principle:** Match the **visual appearance** exactly, but optimize the **internal structure** for performance.

---

## **What MUST Match Exactly:**

### ✅ **Visual Properties (No Deviation Allowed):**
- Dimensions (width, height) from theme files
- Colors (exact hex values, including shape-specific)
- Font sizes for all size variants
- Font weights
- Margins, padding
- Border-radius values
- Border properties (width, style, colors)
- Box shadows (or lack thereof)
- Transitions (duration, timing-function)
- Visual behavior (animations, state changes)

### ⚠️ **What Can Be Optimized:**
- **DOM structure** - fewer nodes is better
- **Lazy creation** - create elements only when needed
- **Code organization** - cleaner, more maintainable code
- **Memory usage** - cleanup when elements not needed
- **Property storage** - lightweight store instead of heavy framework

### ❌ **What Should NEVER Be "Improved":**
- Default theme values (don't change colors to "look better")
- Dimensions (don't round to "nicer" numbers)
- Visual effects (don't add shadows if old component doesn't have them)
- Margins/padding (don't adjust for "better spacing")

---

## **DRY Principle - Single Source of Truth:**

### **4. PROPERTY_SETTINGS Is the Master Definition**

**CRITICAL:** Define each attribute **once** in `PROPERTY_SETTINGS`. Everything else auto-generates from it.

✅ **Auto-generate OBSERVED_ATTRIBUTES:**
```typescript
// ❌ OLD Pattern - Manual redundancy (error-prone)
private static readonly OBSERVED_ATTRIBUTES = [
  'label',
  'labelon',
  'labeloff',
  'value',
  'receivestatevalue'
];

// ✅ NEW Pattern - Auto-generated from PROPERTY_SETTINGS
private static readonly OBSERVED_ATTRIBUTES = Ch5LightToggle.PROPERTY_SETTINGS.map(
  setting => setting.name.replace(/([A-Z])/g, match => match.toLowerCase()).toLowerCase()
);
```

**Why:** Eliminates manual sync errors. Add a property in `PROPERTY_SETTINGS`, get observed attribute automatically.

✅ **Auto-generate Signal Registry Entries:**
```typescript
public static registerSignalAttributeTypes(): void {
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
```

**Why:** No separate `SIGNAL_ATTRIBUTE_TYPES` constant needed. Signal metadata (`contractName: true`, join types) lives in `PROPERTY_SETTINGS`.

✅ **Module-level Calls:**
```typescript
// At end of file (module side-effects)
Ch5LightToggle.registerCustomElement();
Ch5LightToggle.registerSignalAttributeTypes();  // ← Must call this!
```

✅ **Required Import:**
```typescript
import { Ch5SignalAttributeRegistry } from "../ch5-common/ch5-signal-attribute-registry";
```

**Benefits:**
- ✅ One source of truth: `PROPERTY_SETTINGS`
- ✅ Zero redundancy (DRY principle)
- ✅ Impossible to forget signal registry registration
- ✅ Automatic kebab-case conversion
- ✅ Less code, fewer bugs

### **4.1. SCSS Mixins Pattern (Theme Files)**

**CRITICAL:** Mixins should APPLY styles by READING variables, NOT set variable values.

❌ **WRONG Pattern - Setting variables (redundant):**
```scss
// Don't do this - variables already set in _variables.scss and _size.scss
@mixin ch5-light-toggle-size($width, $height) {
  --ch5-light-toggle--handle-width: #{$width}px;  // ❌ Sets the variable
  --ch5-light-toggle--handle-height: #{$height}px;
}
```

✅ **CORRECT Pattern - Reading variables (ch5-button style):**
```scss
// Apply styles by reading variables that are already set elsewhere
@mixin ch5-light-toggle-transitions() {
  transition-duration: var(--ch5-light-toggle--transition-duration);  // ✅ Reads the variable
  transition-timing-function: var(--ch5-light-toggle--transition-timing-function);
}

@mixin ch5-light-toggle-content-styles() {
  .ch5-light-toggle__label {
    font-size: var(--ch5-light-toggle--label-font-size);  // ✅ Reads variables
    color: var(--ch5-light-toggle--label-color);
  }
  
  .ch5-light-toggle__on-icon,
  .ch5-light-toggle__off-icon {
    font-size: var(--ch5-light-toggle--icon-size);  // ✅ Reads variables
    font-weight: var(--ch5-light-toggle--icon-font-weight);
  }
}
```

**Why this matters:**
- ✅ Mixins are for **reusable style blocks**, not variable assignment
- ✅ Variables set once in `_variables.scss` (defaults) and `_size.scss` (overrides)
- ✅ Mixins read those variables to apply consistent styling across contexts
- ✅ Follows ch5-button pattern exactly (see `_button-mixins.scss`)
- ✅ Reduces code duplication without creating redundancy

**Reference implementation:** [CH5ThemeEditor/src/ch5-light-toggle/scss/_light-toggle-mixins.scss](../../../CH5ThemeEditor/src/ch5-light-toggle/scss/_light-toggle-mixins.scss)

---

## **Specific Technical Learnings:**

### **5. Shape-Dependent CSS Behavior**
Some properties change based on shape attribute - this is **pure-CSS logic**:

**Old ch5-toggle knob sizing:**
```scss
// Default (rectangle)
.ch5-toggle__handle a { 
  width: 50%;      // ← 50% of handle
  height: 100%; 
}

// Circle override
&.ch5-toggle--circle .ch5-toggle__handle a { 
  width: auto;
  height: 100%;
  aspect-ratio: 1/1;  // ← Square (width = height)
}
```

**Lesson:** Read the SCSS carefully to understand shape-specific overrides. Don't hardcode a single knob size.

### **6. Exact Color Values Matter**
Small differences are intentional:
```scss
❌ #ccc          ✅ #d8d9db  (circle OFF)
❌ #4caf50       ✅ #4bd865  (handle ON)
❌ #666 (gray)   ✅ #fff (white for off labels/icons!)
```

**Lesson:** Copy exact hex values from old theme files. Don't use "close enough" colors.

### **7. Border-Radius Has Specific Values**
```scss
❌ 10px, 12px, 50%     ✅ 9999px for circle (creates perfect circle)
❌ 4px, 5px            ✅ 1px for rectangle
```

**Lesson:** `border-radius: 9999px` is intentional (creates perfect circle regardless of size).

### **8. Font Sizes & Weights Are Precise**
```scss
// Regular size (verified from OLD theme files)
❌ Label: 14px or 16px      ✅ Label: 10px (for on/off labels INSIDE toggle)
❌ Icon: 12px or 16px       ✅ Icon: 12px (for icons INSIDE toggle)
❌ Weight: 900 or 600       ✅ Weight: 400 (normal) for both labels and icons
```

**CRITICAL:** The old ch5-toggle uses:
- **10px** for on/off labels inside the toggle handle (regular size)
- **12px** for icons inside the toggle handle (regular size)
- **normal (400)** font weight for both (NOT bold)

**Lesson:** Every size has specific font values in theme files - check `--ch5-toggle--on-label-regular-font-size: 10px` and `--ch5-toggle--on-regular-icon-size: 12px`. Do NOT use 16px!

### **9. Margins Are Specific, Not Generic**
```scss
❌ --label-margin: 8px     ✅ 5px (from old toggle)
❌ --icon-margin: 4px      ✅ 2px left/right, 0px top/bottom
❌ Missing handle margin   ✅ 10px for both circle and rectangle
```

**Lesson:** Check **every margin** property in old theme files individually.

### **10. Knob Offset / Gap**
```scss
❌ 2px offset (assumed for visual gap)
✅ 0px (knob flush to edges in old toggle)
```

**Lesson:** If you think something should have a gap/padding, **verify** it in the old component. Don't add "improvements."

### **11. Box Shadows & Effects**
```scss
❌ box-shadow: 0 2px 4px rgba(0,0,0,0.2)
✅ box-shadow: none  (old toggle has no shadow)
```

**Lesson:** Don't add visual effects that didn't exist in the old component.

### **12. Rectangle vs Circle Have Different Colors**
```scss
// Circle
--circle-background-color: #d8d9db
--circle-handle-on-background-color: #4bd865

// Rectangle (separate variables!)
--rectangle-background-color: #464747
--rectangle-handle-off-background-color: #888
```

**Lesson:** Search for shape-specific color variables, not just generic ones.

### **13. Border Properties**
```scss
❌ Missing                        ✅ Circle has borders:
                                     width: 0.25em
                                     style: solid
                                     off-color: #d8d9db
                                     on-color: #4bd865
```

**Lesson:** Check for border-width, border-style, border-color as separate variables.

### **14. Container Padding**
```scss
❌ 4px (seemed reasonable)
✅ 0px (old toggle has no padding)
```

**Lesson:** Old components may have zero padding - verify, don't assume.

---

## **Process Learnings:**

### **15. Verification Workflow**
**MANDATORY STEPS before writing any code:**

1. **Read theme files FIRST:**
   ```bash
   # Find ALL theme variables for old component
   findstr /C:"theme-ch5-toggle" "CH5ThemeEditor\src\ch5-core\themes\mixins\_light-mixin.scss"
   ```

2. **Read old component SCSS:**
   ```
   CH5ThemeEditor/src/ch5-toggle/scss/_toggle-default.scss
   CH5ThemeEditor/src/ch5-toggle/scss/_variables.scss
   CH5ThemeEditor/src/ch5-toggle/scss/toggle_size.scss
   ```

3. **Read old component TypeScript to UNDERSTAND behavior (not copy DOM):**
   ```
   CH5ComponentLibrary/src/ch5-toggle/ch5-toggle.ts
   ```
   - What elements exist?
   - Which are always needed vs. optional?
   - How can we reduce nodes through lazy creation?

4. **Create comparison table BEFORE coding:**
   | Property | Theme Value | Notes |
   |----------|-------------|-------|
   | Width | 100px | Not 80px! |
   | Height | 33px | Not 20px! |
   | ... | ... | ... |

5. **Plan DOM optimization:**
   - Old component: X elements always created
   - New component: Y elements created lazily
   - Savings: Z nodes per instance × 1000 instances = Z,000 fewer nodes

### **16. When in Doubt, ASK QUESTIONS**

❌ **Don't assume and implement**
❌ **Don't guess what the user wants**
❌ **Don't add features without clarification**

✅ **Ask before implementing:**
- "Should the label element be created only when label is set, or always upfront?"
- "The old component has property X - is this needed in the light version?"
- "I see two ways to implement Y - which approach do you prefer?"
- "Should I optimize the DOM structure, or match the old component exactly?"

**If uncertain about ANY feature, ASK before coding.**

### **17. Don't Optimize Without Permission (Visual Properties)**
❌ "I'll add a gap so the knob doesn't stick to edges"  
❌ "I'll round this to a nicer number"  
❌ "I'll use a modern box-shadow"

✅ **Match the old component's visual appearance EXACTLY**, even if it seems suboptimal

✅ **DO optimize performance** (DOM structure, lazy creation, memory usage)

### **18. When User Questions, Re-verify**
If the user asks "did you compare with the old component?", it means:
- **You probably didn't verify thoroughly enough**
- **Stop and actually read the source files**
- **Don't defend your assumptions - check the code**

---

## **Documentation Learnings:**

### **19. Variables Need Complete Documentation**
Every theme variable MUST have:
```scss
/// description: Clear description
/// type: unit | color | list | number
/// values: Examples
/// show-theme-editor: true | false
/// example: Concrete example
/// related-theme-variable: --theme-* (for component vars only)
```

Missing doc blocks = broken theme editor tooling.

### **20. Size Variants Need Individual Values**
Don't assume linear scaling. Check theme files for each size:
```scss
// ❌ Assumed
x-small: 60×16  (guessed at 75% of regular)

// ✅ Actual (from theme files)
x-small: 80×27  (specific values)
```

### **21. Document Performance Improvements**
In the component's `.md` file, include:
```markdown
## Performance Optimization

### Lazy DOM Creation
The light version creates elements only when needed:

- **Label**: Created only when `label` attribute is set
- **Icon**: Created only when `iconOn`/`iconOff` are set
- **On/off labels**: Created only when `labelOn`/`labelOff` are set

**Savings:** At 1000 instances without labels, saves 5000 DOM nodes compared to old component.

### DOM Structure Comparison
- **Old component**: 8 elements always created (handle, knob, 2 containers, 2 labels, 2 icons)
- **New component**: 2-8 elements based on actual content
- **Average use case**: 4 elements (handle, knob, 1 container, 1 label) = 50% reduction
```

---

## **Summary Checklist:**

Before implementing any light component, complete this checklist:

### **Visual Properties (Must Match Exactly):**
- [ ] Read **all** theme variables for old component in `_light-mixin.scss`
- [ ] Read old component's SCSS files (all partials)
- [ ] Create comparison table of ALL visual properties
- [ ] Verify dimensions (don't trust CSS min-width/min-height)
- [ ] Verify colors (exact hex values, check for shape-specific)
- [ ] Verify font sizes for ALL size variants
- [ ] Verify font weights (labels vs icons may differ)
- [ ] Verify ALL margins (label, icons, handle, containers)
- [ ] Verify border-radius values (circle: 9999px, rectangle: 1px)
- [ ] Verify box-shadows (may be none)
- [ ] Verify padding (may be 0)
- [ ] Check for shape-dependent CSS behavior
- [ ] Check for border properties (width, style, colors)
- [ ] Verify transitions (duration, timing-function)

### **DOM Optimization (Performance):**
- [ ] Analyze old component's DOM structure
- [ ] Identify always-needed vs. optional elements
- [ ] Implement lazy creation for optional elements
- [ ] Implement cleanup when elements removed
- [ ] Calculate and document node savings
- [ ] Ensure visual appearance still matches exactly

### **DRY Principle & Code Patterns:**

**TypeScript (CH5ComponentLibrary):**
- [ ] Import `Ch5SignalAttributeRegistry` from `ch5-common`
- [ ] Define attributes ONCE in `PROPERTY_SETTINGS` array
- [ ] Auto-generate `OBSERVED_ATTRIBUTES` from `PROPERTY_SETTINGS` using `.map()`
- [ ] Implement `registerSignalAttributeTypes()` method
- [ ] Call `registerSignalAttributeTypes()` at module level (after `registerCustomElement()`)
- [ ] Mark signal attributes with `contractName: true` in `PROPERTY_SETTINGS`
- [ ] Verify no manual `SIGNAL_ATTRIBUTE_TYPES` constant exists (redundant)
- [ ] Ensure no duplicate attribute definitions across files

**SCSS Mixins (CH5ThemeEditor):**
- [ ] Create `_<component>-mixins.scss` file following ch5-button pattern
- [ ] Mixins should APPLY styles by READING variables (not setting them)
- [ ] Define reusable style blocks (transitions, content styles, etc.)
- [ ] Import mixins in main component SCSS file
- [ ] Variables set once in `_variables.scss` (defaults) and `_<feature>.scss` (overrides)
- [ ] Mixins read those variables for consistent styling across contexts
- [ ] NO variable assignment inside mixins (that's redundant)

### **Process:**
- [ ] **ASK QUESTIONS** when uncertain about any feature
- [ ] When in doubt, verify against source code (don't guess)
- [ ] Document performance improvements in `.md` file

---

## **Key Takeaways:**

> **"Match visual appearance exactly. Optimize internal structure aggressively. Define attributes once."**

1. **Visual properties** (colors, dimensions, fonts, margins) = **MUST MATCH EXACTLY** from theme files
2. **DOM structure** = **OPTIMIZE FOR PERFORMANCE** (fewer nodes, lazy creation)
3. **Code patterns** = **FOLLOW DRY PRINCIPLE** (auto-generate from PROPERTY_SETTINGS)
4. **When uncertain** = **ASK QUESTIONS** before implementing

**This applies to EVERY property: dimensions, colors, fonts, margins, borders, shadows, transitions, and behavior.**

**The goal:** A component that LOOKS identical but PERFORMS better through smart DOM optimization and follows modern DRY patterns.


1. **Dimensions** ✅ FIXED in light-mixin
   - Was: 80×40 (guessed, wrong)
   - **Now: 100×33** (verified from old toggle theme files)

2. **Colors** ✅ FIXED in light-mixin
   - Circle OFF: Was #ccc → **Now #d8d9db** (from old toggle)
   - Handle ON: Was #4caf50 → **Now #4bd865** (from old toggle)
   - Off label/icon: Was #666 → **Now #fff (white)** (from old toggle)
   - Added: Rectangle-specific colors (#464747, #888)
   - Added: Circle border properties (0.25em, solid, colors)

3. **Font Sizes** ✅ FIXED in light-mixin
   - On/off labels (inside toggle): Was 16px → **Now 10px** (regular size from old toggle)
   - Icons (inside toggle): Was 16px → **Now 12px** (regular size from old toggle)
   - Main label (outside toggle): Kept at 16px (correct value)

4. **Font Weights** ✅ FIXED in light-mixin
   - On/off labels: Was 900 (extra bold) → **Now 400 (normal)** (from old toggle)
   - Icons: Was 600 (semi-bold) → **Now 400 (normal)** (from old toggle)
   - On/off labels: **900** (bold, from old toggle)
   - Icons: **600** (semi-bold, from old toggle)

5. **Margins** ✅ FIXED in light-mixin
   - Label margin: Was 8px → **Now 5px** (from old toggle)
   - Icon margins: **2px** horizontal (from old toggle)
   - Handle margin: **10px** (added, from old toggle)

6. **Other Properties** ✅ FIXED in light-mixin
   - Knob box-shadow: Was rgba(0,0,0,0.2) → **Now none** (old toggle has no shadow)
   - Container padding: Was 4px → **Now 0px** (old toggle has no padding)

### Remaining Work:

⚠️ **Need to update:**
1. `_variables.scss` - Add all new theme variable references
2. Dark/High-contrast/Zoom theme mixins - Apply same corrections
3. SCSS partials - Update to use new variables (rectangle colors, borders, weights, margins)
4. Size variants - Verify font sizes for all sizes match old toggle

### Old Toggle Reference Values (from light-mixin):

```scss
// Dimensions (regular)
--theme-ch5-toggle--handle-width-regular: 100px;
--theme-ch5-toggle--handle-height-regular: 33px;

// All Sizes:
x-small: 80×27px   (knob: 27×27, travel: 53px)
small:   90×30px   (knob: 30×30, travel: 60px)
regular: 100×33px  (knob: 33×33, travel: 67px)
large:   125×42px  (knob: 42×42, travel: 83px)
x-large: 150×50px  (knob: 50×50, travel: 100px)

// Colors
Circle OFF: #d8d9db
Circle ON: #4bd865
Rectangle BG: #464747
Rectangle handle OFF: #888
Knob: white
On/off labels: white
On/off icons: white

// Font Sizes (regular)
Main label: 16px
On/off labels: 16px
Icons: 16px

// Font Weights
On/off labels: 900
Icons: 600

// Margins
Label: 5px all sides
Icons: 2px left/right, 0px top/bottom
Handle: 10px

// Other
Knob shadow: none
Container padding: 0px
Border (circle): 0.25em solid
Transitions: 300ms ease
```

### Next Steps:

1. Complete _variables.scss update with all new properties
2. Update remaining theme mixins (dark, high-contrast, zoom)
3. Update SCSS partials to use new variables
4. Verify all size variants
5. Test compilation

**Lesson Learned:** Always verify EVERY default value against the actual old component theme files, never assume or guess values!
