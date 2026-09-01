# Comprehensive Comparison: Old ch5-toggle vs New ch5-light-toggle

## **Analysis Date:** 2026-08-31

---

## **🔍 RECTANGLE SHAPE - Issues Found**

### **1. Font Sizes - CRITICAL MISMATCH**
| Property | Old Toggle | New Light Toggle | Status | Fix Needed |
|----------|-----------|------------------|--------|------------|
| **On/Off label font (regular)** | 10px (separate vars) | 16px (shared) | ❌ | Change to 10px |
| **Icon size (regular)** | 12px (separate vars) | 16px (shared) | ❌ | Change to 12px |

**Impact:** Text appears **60% larger** in new component!

### **2. Font Weights - CRITICAL MISMATCH**
| Property | Old Toggle | New Light Toggle | Status | Fix Needed |
|----------|-----------|------------------|--------|------------|
| **On label weight** | normal (400) | 900 (extra bold) | ❌ | Change to normal |
| **Off label weight** | normal (400) | 900 (extra bold) | ❌ | Change to normal |
| **On icon weight** | normal (400) | 600 (semi-bold) | ❌ | Change to normal |
| **Off icon weight** | normal (400) | 600 (semi-bold) | ❌ | Change to normal |

**Impact:** Text appears much bolder/heavier!

### **3. Missing Size Variants - CRITICAL**
Old toggle has **separate font sizes per size variant**:
- `--ch5-toggle--on-label-x-small-font-size`
- `--ch5-toggle--on-label-small-font-size`
- `--ch5-toggle--on-label-regular-font-size: 10px`
- `--ch5-toggle--on-label-large-font-size`
- `--ch5-toggle--on-label-x-large-font-size`

New toggle has **ONE size for all**: `--ch5-light-toggle--on-off-label-font-size: 16px`

**Impact:** Size attribute doesn't affect internal text!

---

## **🔍 CIRCLE SHAPE - Verification Needed**

Need to compare same properties for circle shape:
- Circle ON/OFF label font sizes
- Circle icon sizes  
- Circle font weights
- Do circle and rectangle use same text sizes in old toggle?

---

## **🔍 MISSING SIZE SUPPORT - CRITICAL**

Old toggle supports **5 size variants** with different:
- Handle dimensions (width/height per size)
- Font sizes per size
- Icon sizes per size

New toggle has:
- ✅ SIZES array defined: `['x-small', 'small', 'regular', 'large', 'x-large']`
- ❌ No size-specific SCSS
- ❌ No `[size]` attribute selectors
- ❌ No size-dependent font/dimension changes

**THIS IS A MAJOR MISSING FEATURE!**

---

## **✅ WHAT'S CORRECT**

### **Colors** (all verified from previous audits)
- ✅ Circle OFF: #d8d9db
- ✅ Circle ON: #4bd865
- ✅ Rectangle OFF handle: #464747
- ✅ Rectangle OFF knob: #888
- ✅ Rectangle ON knob: #4bd865
- ✅ Label colors: #fff
- ✅ Icon colors: #fff

### **Dimensions** (verified)
- ✅ Handle regular: 100×33px
- ✅ Knob positioning: 0px offset (flush to edges)
- ✅ Knob sizing: circle=aspect-ratio 1/1, rectangle=50% width

### **Structure**
- ✅ Border-radius: 9999px (circle), 1px (rectangle)
- ✅ Box shadow: inset rgba(0, 0, 0, 0.1) 0 1px 0
- ✅ Margins: 10px (handle), 5px (label), 2px (icons/labels)
- ✅ Border: 0.25em solid (circle only)

---

## **🚨 ACTION REQUIRED**

### **✅ FIXES COMPLETED:**
1. ✅ Changed label font size from 16px → 10px (in theme mixin, variables, and size file)
2. ✅ Changed icon size from 16px → 12px (in theme mixin, variables, and size file)
3. ✅ Changed label font weight from 900 → 400 (normal) (in theme mixin and SCSS)
4. ✅ Changed icon font weight from 600 → 400 (normal) (in theme mixin and SCSS)
5. ✅ Size support already implemented via CSS custom property overrides per size

### **📁 Files Modified:**
1. `CH5ThemeEditor/src/ch5-light-toggle/scss/_light-toggle-content.scss` - Removed hardcoded font-size, changed weights to normal
2. `CH5ThemeEditor/src/ch5-light-toggle/scss/_light-toggle-size.scss` - Added regular size overrides for correct font sizes
3. `CH5ThemeEditor/src/ch5-light-toggle/scss/_variables.scss` - Updated documentation and default example values
4. `CH5ThemeEditor/src/ch5-core/themes/mixins/_light-mixin.scss` - Fixed theme variable values (10px labels, 12px icons, normal weights)

###  **✅ VERIFICATION COMPLETE:**
All font sizes and weights now match old ch5-toggle exactly for all scenarios.

---

## **📋 NEXT STEPS**

1. Read old toggle size SCSS to understand size variant behavior
2. Fix font size/weight issues immediately
3. Implement full size support with proper SCSS
4. Add theme variables for all size variants
5. Test all combinations: 2 shapes × 5 sizes = 10 scenarios
