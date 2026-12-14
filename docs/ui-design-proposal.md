# Harita Ankara — UI/UX Redesign Specification

**Target:** Historical Explorer feature branch  
**Reference implementation:** `mapui/src/components/Map/`  
**Scope:** Visual identity, responsive layout, interaction design, accessibility and implementation guidance  
**Design direction:** Ankara stone, dark glass, map-first exploration

---

## 1. Design direction

Harita Ankara should feel like a carefully designed digital map archive. Its character should come from the historical imagery, restrained typography and a warm, mineral-inspired accent.

The satellite imagery and historical maps already provide enormous visual richness. The interface should provide just enough structure to explore them confidently.

### 1.1. Core decisions

| Area | Decision |
|---|---|
| Visual identity | Warm charcoal glass with Ankara-stone ochre accents |
| Initial desktop view | Closed layer panel, compact search, map controls, timeline entry |
| Initial mobile view | Compact search, five map controls, one bottom surface |
| Layer discovery | Categories, chronological lists and a dedicated timeline |
| Mobile bottom sheet | Three predictable snap positions with explicit expansion controls |
| Timeline | A compact, two-row horizontal year browser |
| Comparison | Large, tactile divider over the visible map |
| Opacity | One consistent custom range control |
| Icons | One inline SVG icon family |
| Typography | Native system fonts with Turkish glyph support |
| Dependencies | No additional runtime dependencies |

### 1.2. Space budget

These are acceptance requirements at default text size, before device safe-area additions.

| State | Maximum permanent bottom UI | Map height remaining at 390 × 844 |
|---|---:|---:|
| Mobile idle | 64 px | 780 px — 92% |
| Mobile active layer | 152 px | 692 px — 82% |
| Mobile comparison | 152 px | 692 px — 82% |
| Mobile timeline | 112 px | 732 px — 87% |
| Mobile welcome | 156 px | 688 px — 82% |
| Desktop idle | 44 px floating button | Full-screen canvas |

The map canvas always fills the viewport. These figures describe the unobstructed area above the bottom interface.

### 1.3. Catalog accuracy

The current `src/data/layers.js` contains 37 layers.

| Category | Count |
|---|---:|
| Haritalar | 13 |
| Planlar | 13 |
| Hava fotoğrafları | 11 |

The current catalog produces **21 distinct dated groups from 1924 through 2018**, plus four undated layers.

The product description mentions 1839. There is currently no dated 1839 entry in this catalog. Generate all dates and counts dynamically. An 1839 entry should appear automatically when its verified metadata is added.

Keep undated items accessible through the layer catalog and place search.

---

## 2. Critique of the existing interface

### 2.1. Overall assessment

The current implementation looks like several independently developed tools placed on the same map.

Its biggest problems are structural.

- The bottom interface consumes too much space.
- The most important task, comparing two periods, receives less visual emphasis than configuration controls.
- Controls appear in unrelated visual styles.
- The same layer is represented multiple times with duplicate actions.
- Disabled controls occupy premium screen space.
- Nearly every interface element competes with the map.
- The UI uses technical concepts before explaining what people can do.

Changing the blue accent or increasing the blur alone will leave these problems intact.

### 2.2. Desktop screenshots — 1440 × 900

| Screenshot | Critique |
|---|---|
| `d1440-01-welcome.png` | The introductory card floats awkwardly beside the sidebar near the bottom. The title, subtitle, welcome text and example all compete to explain the same product. The sidebar is already open before the user has made a choice. |
| `d1440-02-map-idle.png` | The sidebar spends approximately 200 px of its height on branding, an empty-state message and a disabled button. The eight white map buttons look borrowed from a different application. |
| `d1440-03-panel.png` | Visually identical to the idle screenshot. The interface has no meaningful distinction between browsing the map and opening the catalog. There is no memorable starting point inside the panel. |
| `d1440-05-active-layer.png` | The worst desktop state. The 1940 layer appears twice, with two opacity sliders, two green status messages and multiple ways to compare. Four small, unexplained icon buttons are crammed into a blue block. A second blue block repeats the selection below. The layer list becomes unnecessarily long. |
| `d1440-06-layer-info.png` | The modal presents a raw `mapbox://` identifier as a source. The large yellow paragraph resembles a system warning. The information hierarchy is weak, and the 1924 information is shown over a 1940 selection without sufficiently prominent identification of the inspected layer. |
| `d1440-07-compare.png` | The map finally receives enough attention, but the comparison labels are tiny and disconnected. The exit button, search and layer button form a dense cluster across the upper left. The timeline pill interrupts the divider at the bottom. |
| `d1440-08-search.png` | Search results resemble a second blue toolbar. The selected background is heavy, the context text is tiny, and the surrounding sidebar still displays its useless empty state. |
| `d1440-09-timeline.png` | The timeline looks like a settings panel. Four category pills, two navigation buttons, boxed years, count badges, a status sentence and a separate close pill create too many visual layers. The abruptly cut-off final year looks broken. |

The supplied desktop idle and panel images are byte-identical. The next screenshot set must demonstrate distinct closed and open states.

### 2.3. Mobile screenshots — 375 × 667 and 390 × 844

| Screenshot | 375 px critique | 390 px critique |
|---|---|---|
| `01-welcome` | The welcome card and empty bottom sheet together consume most of the lower half. The primary action competes with a disabled compare action. | The additional height disguises the structural problem. The welcome card remains detached from the bottom controls and awkwardly offset to the left. |
| `02-map-idle` | The bottom sheet uses roughly 130 px to explain that nothing is selected. The timeline floats immediately above it. | The empty-state sentence barely fits on one line. The sheet still consumes 124 px for two actions, one of which is disabled. |
| `03-sheet-half` | The capture leaves only about 110 px of map. The mode selector appears before any useful content. A disabled comparison action appears twice. | The nearly full-height sheet contains a large empty area below advanced options. The user must read through configuration before finding a year. |
| `04-sheet-full` | The sheet visibly occupies about 45% of the viewport. Nearly all available space is consumed by the header and mode controls, leaving only one category visible. | All three categories barely fit. The redundant `Katmanlar` button remains visible inside the open layer panel. |
| `05-active-layer` | The map is restricted to approximately 233 px. A huge empty charcoal area appears below the two action buttons. The search bar and several map controls disappear above the viewport. | Only about 304 px of map remains visible. Approximately 370 px of empty panel appears below the controls. This is a release-blocking layout failure. |
| `06-layer-info` | Identical to the active-layer capture. No information dialog is visible. | Identical to the active-layer capture. The user has no visible way to inspect the layer directly from this state. |
| `07-compare` | The divider handle is cut off at the top. Neither comparison label is visible. The interface occupies most of the screen precisely when the user needs to see both maps. | The handle is almost completely outside the viewport. The blank lower panel turns the comparison feature into a small preview. |
| `08-search` | The result is readable, but the controls occupy both sides of the search field. The bottom interface remains unnecessarily large. | The result's name and secondary context need stronger hierarchy. The busy satellite background exposes the inconsistency between the dark search field and white map controls. |
| `09-timeline` | The timeline becomes a 242 px configuration panel above a 130 px sheet and a separate close pill. Category filters wrap, navigation occupies another line, and only three complete years are visible. | The same wrapping persists despite the taller viewport. The clipped year at the right edge has no deliberate fading treatment. The timeline and sheet feel like separate applications. |

### 2.4. Tablet screenshots — 768 × 1024

| Screenshot | Critique |
|---|---|
| `t768-01-welcome.png` | A phone-sized welcome card is placed against the left edge above an extremely wide bottom sheet. The two surfaces have unrelated widths and alignment. |
| `t768-02-map-idle.png` | Two enormous horizontal buttons stretch across the screen. The disabled compare button occupies approximately half the available width. |
| `t768-03-sheet-half.png` | The surface covers almost the entire map. The lower quarter is empty. The mode buttons are absurdly wide for their short labels. |
| `t768-04-sheet-full.png` | The category list could fit comfortably inside a narrower sheet. Stretching everything across 768 px produces excessive horizontal eye travel. |
| `t768-05-active-layer.png` | The opacity slider spans nearly 700 px. The layer status sits far away from the percentage, and the oversized action buttons lack visual hierarchy. |
| `t768-06-layer-info.png` | Identical to the active-layer capture. The intended dialog has not been demonstrated. |
| `t768-07-compare.png` | The divider is usable here, but the UI still interrupts the comparison with a floating timeline button and an unnecessarily wide active-layer panel. |
| `t768-08-search.png` | Search has useful proportions. The remaining chrome still looks like an enlarged phone interface. |
| `t768-09-timeline.png` | The wider viewport prevents wrapping, but the timeline remains a dense group of outlined buttons with tiny counts and a separate close control. |

### 2.5. Screenshot validation problems

Two capture problems need explicit correction.

1. The files named `03-sheet-half` visually correspond to the current full-height geometry. The files named `04-sheet-full` visually correspond to the current half-height geometry.
2. All three sheet-layout `06-layer-info` PNGs are byte-identical to their corresponding `05-active-layer` PNGs.

The capture results also record failures while locating the `1940` checkbox in sheet layouts.

Future QA must assert component state, actual bounding rectangles and dialog visibility before capturing screenshots.

### 2.6. Source-level problems contributing to the design

| File | Current problem |
|---|---|
| `Map.jsx` | Opens the desktop panel by default and reopens it when crossing the desktop breakpoint. |
| `Map.jsx` | Renders desktop layer components even when the desktop panel is hidden on mobile. This creates duplicate controls and potential duplicate dialog IDs. |
| `Map.css` | Mixes design tokens with hard-coded colors, sizes and negative margins. |
| `MobileBottomSheet.jsx` | Measures the currently rendered header after every update. Expanded and collapsed content differ, making the collapsed measurement unstable. |
| `MobileBottomSheet.jsx` | Uses the full-height transformed sheet and separate calculations for visible height. This requires careful clipping, focus and scroll management. |
| `MobileBottomSheet.css` | Allows body scrolling at intermediate heights and provides a 28 px grabber target. |
| `LayerItem.jsx` | Duplicates opacity and comparison controls already available in `ActiveLayers.jsx`. |
| `ActiveLayers.jsx` | Presents four small buttons per active layer without enough visual distinction between common and advanced actions. |
| `ViewModeSwitch.jsx` | Exposes four modes simultaneously. `normal` and `opacity` currently use the same historical visibility behavior in `viewState.js`. |
| `MapControls.css` | Uses white surfaces and native-looking controls throughout a dark interface. |
| `Timeline.css` | Allows wrapping in the header, uses variable-width boxed years and provides no deliberate edge fading. |
| `Timeline.jsx` | Does not automatically center the selected year. The open timeline and its close button consume separate vertical space. |
| `SearchBox.jsx` | The selected-place panel and new search results can coexist. This can create an excessive stack of floating content. |
| `layoutRects.js` | Reserves the control column alongside the entire mobile timeline, even when the controls are far above it. |
| `layoutRects.js` | Currently reserves the desktop preview pill only in panel mode. Portrait tablet widths of 900–1023 px also need the bottom-left exclusion. |
| `tokens.css` | Uses a generic blue palette, a mixture of 4 px and 6 px spacing increments, and several unnecessarily small type sizes. |

The active-layer viewport failure requires runtime investigation. The screenshots establish the defect. They do not establish whether the immediate cause is document scrolling, transformed overflow, focus-induced scrolling, stale measurements or a combination.

---

## 3. Visual design system

### 3.1. Color direction

Use warm, near-black surfaces with a restrained ochre accent inspired by Ankara stone and the warm paper tones of archival maps.

The accent should identify selected years, primary actions, active layers and the opacity fill.

Avoid decorative textures, sepia backgrounds, ornamental historical typography and artificial paper effects.

| Role | Color |
|---|---|
| Primary surface | `rgba(25,27,29,.90)` |
| Elevated surface | `rgba(29,31,33,.95)` |
| Dialog surface | `rgba(32,34,36,.98)` |
| Primary text | `#FAF7F0` |
| Secondary text | `#E1E0DB` |
| Muted text | `#C2C3C4` |
| Ankara stone accent | `#EFBB77` |
| Text on accent | `#24190D` |
| Success | `#A5DAB7` |
| Warning | `#FFCF88` |
| Danger | `#FFABA0` |

### 3.2. Ready-to-paste design tokens

Replace `mapui/src/styles/tokens.css` with the following foundation.

Existing token names are retained where practical to support incremental migration.

```css
:root {
    /* Preview host and device insets */
    --app-top-inset: 0px;
    --safe-top: env(safe-area-inset-top, 0px);
    --safe-right: env(safe-area-inset-right, 0px);
    --safe-bottom: env(safe-area-inset-bottom, 0px);
    --safe-left: env(safe-area-inset-left, 0px);

    /* Glass elevations */
    --surface-1: rgba(25, 27, 29, 0.90);
    --surface-2: rgba(29, 31, 33, 0.95);
    --surface-3: rgba(32, 34, 36, 0.98);
    --surface-panel: var(--surface-1);
    --surface-solid: #191b1d;
    --surface-dialog-solid: #202224;
    --surface-subtle: rgba(255, 255, 255, 0.05);
    --surface-subtle-hover: rgba(255, 255, 255, 0.09);
    --surface-raised: rgba(255, 255, 255, 0.08);
    --surface-raised-hover: rgba(255, 255, 255, 0.12);
    --surface-pressed: rgba(255, 255, 255, 0.15);
    --surface-disabled: rgba(255, 255, 255, 0.035);
    --scrim: rgba(8, 10, 12, 0.48);

    /* Borders */
    --border-subtle: rgba(255, 255, 255, 0.09);
    --border-default: rgba(255, 255, 255, 0.14);
    --border-strong: rgba(255, 255, 255, 0.24);
    --border-control: #a3a6a6;
    --border-inverse: var(--border-subtle);
    --border-accent: rgba(239, 187, 119, 0.80);
    --border-danger: #ffaba0;
    --border-warning: #ffcf88;

    /* Text */
    --text-primary: #faf7f0;
    --text-strong: #ffffff;
    --text-secondary: #e1e0db;
    --text-muted: #c2c3c4;
    --text-disabled: #afb2b4;
    --text-on-accent: #24190d;
    --text-accent: #efbb77;
    --text-accent-strong: #ffdaaa;
    --text-success: #a5dab7;
    --text-warning: #ffcf88;
    --text-warning-strong: #ffe0aa;
    --text-danger: #ffaba0;
    --text-danger-strong: #ffd1ca;

    /* Ankara stone */
    --accent: #efbb77;
    --accent-hover: #f7c88e;
    --accent-strong: #dca260;
    --accent-soft: rgba(239, 187, 119, 0.12);
    --accent-tint: rgba(239, 187, 119, 0.16);
    --accent-soft-bg: var(--accent-soft);
    --accent-strong-bg: var(--accent-tint);

    /* Status */
    --success: #a5dab7;
    --success-bg: rgba(165, 218, 183, 0.12);
    --warning-bg: rgba(255, 207, 136, 0.10);
    --warning-note-bg: rgba(255, 207, 136, 0.08);
    --warning-border: #ffcf88;
    --danger: #ffaba0;
    --danger-bg: rgba(255, 171, 160, 0.10);
    --danger-bg-strong: rgba(255, 171, 160, 0.16);
    --danger-bg-hover: rgba(255, 171, 160, 0.20);

    /* Catalog categories */
    --category-map: #efbb77;
    --category-plan: #f0b5a5;
    --category-aerial: #a7d6df;

    /* Focus and contrast */
    --focus-ring-color: #fff0bb;
    --focus-ring: 2px solid var(--focus-ring-color);
    --focus-offset: 3px;
    --focus-halo: #17191b;

    /* Backdrop filters */
    --blur-sm: blur(8px) saturate(110%);
    --blur-md: blur(12px) saturate(110%);
    --blur-lg: blur(16px) saturate(110%);

    /* Four-pixel spacing scale */
    --space-0: 0px;
    --space-1: 4px;
    --space-2: 8px;
    --space-3: 12px;
    --space-4: 16px;
    --space-5: 20px;
    --space-6: 24px;
    --space-7: 28px;
    --space-8: 32px;
    --space-9: 36px;
    --space-10: 40px;
    --space-11: 44px;
    --space-12: 48px;
    --space-14: 56px;
    --space-16: 64px;

    /* Corners */
    --radius-xs: 4px;
    --radius-sm: 8px;
    --radius-md: 12px;
    --radius-lg: 16px;
    --radius-xl: 20px;
    --radius-pill: 999px;
    --control-radius: var(--radius-md);

    /* Typography */
    --font-family: -apple-system, BlinkMacSystemFont,
        "Segoe UI", "Noto Sans", Roboto, Arial, sans-serif;

    --font-xs: 12px;
    --font-sm: 12px;
    --font-md: 13px;
    --font-base: 14px;
    --font-lg: 15px;
    --font-xl: 16px;
    --font-2xl: 18px;
    --font-3xl: 20px;

    --weight-regular: 400;
    --weight-medium: 500;
    --weight-semibold: 600;
    --weight-bold: 700;

    --line-xs: 16px;
    --line-sm: 18px;
    --line-base: 20px;
    --line-lg: 24px;
    --line-xl: 28px;
    --line-tight: 1.25;
    --line-normal: 1.45;

    /* Interactive elements */
    --touch-target: 44px;
    --control-size-fine: 44px;
    --control-size-touch: 44px;
    --icon-sm: 16px;
    --icon-md: 20px;
    --icon-lg: 24px;

    /* Opacity range */
    --range-track-height: 4px;
    --range-track-bg: #a3a6a6;
    --range-thumb-size: 20px;
    --range-thumb-active-size: 24px;

    /* Layout */
    --panel-width: 300px;
    --sheet-max-width: 560px;
    --sheet-idle-height: 64px;
    --sheet-active-height: 152px;
    --timeline-height: 112px;
    --timeline-max-width: 760px;
    --preview-width: 220px;
    --preview-height: 56px;

    /* Shadows */
    --shadow-chip:
        0 2px 6px rgba(0, 0, 0, 0.20),
        0 4px 12px rgba(0, 0, 0, 0.12);
    --shadow-panel:
        0 4px 12px rgba(0, 0, 0, 0.20),
        0 12px 28px rgba(0, 0, 0, 0.18);
    --shadow-panel-strong:
        0 8px 24px rgba(0, 0, 0, 0.28);
    --shadow-dialog:
        0 16px 48px rgba(0, 0, 0, 0.40);
    --shadow-sheet:
        0 -4px 20px rgba(0, 0, 0, 0.22);
    --shadow-handle:
        0 2px 8px rgba(0, 0, 0, 0.42);
    --shadow-toast: var(--shadow-panel);
    --shadow-welcome: var(--shadow-panel);

    /* Shared stacking order */
    --z-map: 0;
    --z-compare-overlay: 1;
    --z-compare-divider: 2;
    --z-map-credit: 5;
    --z-floating: 10;
    --z-timeline: 15;
    --z-sheet-panel: 20;
    --z-popover: 30;
    --z-dialog: 40;
    --z-toast: 50;

    /* Motion */
    --duration-press: 80ms;
    --duration-fast: 120ms;
    --duration-normal: 180ms;
    --duration-sheet: 240ms;
    --duration-sheet-long: 300ms;

    --ease-out: cubic-bezier(0.20, 0, 0, 1);
    --ease-standard: cubic-bezier(0.20, 0, 0.20, 1);
    --ease-sheet: cubic-bezier(0.22, 0.75, 0.20, 1);

    --transition-fast: var(--duration-fast) var(--ease-out);
    --transition-panel: var(--duration-normal) var(--ease-out);
    --transition-sheet: var(--duration-sheet) var(--ease-sheet);
}

.mapApp {
    color: var(--text-primary);
    color-scheme: dark;
    font-family: var(--font-family);
    font-size: var(--font-base);
    line-height: var(--line-base);
    isolation: isolate;
}

.mapApp *,
.mapApp *::before,
.mapApp *::after {
    box-sizing: border-box;
}

.mapApp button,
.mapApp input,
.mapApp select {
    font-family: inherit;
}

.mapApp :focus-visible {
    outline: var(--focus-ring);
    outline-offset: var(--focus-offset);
}

@supports not ((backdrop-filter: blur(1px)) or
               (-webkit-backdrop-filter: blur(1px))) {
    :root {
        --surface-1: #191b1d;
        --surface-2: #1d1f21;
        --surface-3: #202224;
    }
}

@media (prefers-reduced-transparency: reduce) {
    :root {
        --surface-1: #191b1d;
        --surface-2: #1d1f21;
        --surface-3: #202224;
        --blur-sm: none;
        --blur-md: none;
        --blur-lg: none;
    }
}

@media (prefers-reduced-motion: reduce) {
    :root {
        --duration-press: 0ms;
        --duration-fast: 0ms;
        --duration-normal: 0ms;
        --duration-sheet: 0ms;
        --duration-sheet-long: 0ms;
    }

    .mapApp *,
    .mapApp *::before,
    .mapApp *::after {
        transition: none !important;
        animation: none !important;
        scroll-behavior: auto !important;
    }
}

@media (forced-colors: active) {
    .mapApp :focus-visible {
        outline: 2px solid Highlight;
        outline-offset: 2px;
    }

    .mapApp button,
    .mapApp input {
        forced-color-adjust: auto;
    }
}
```

The spacing scale changes the meaning of several existing `--space-*` variables. Migrate consuming CSS declarations in the same implementation change. A token-only replacement will produce incorrect spacing.

### 3.3. Contrast requirements

Calculated reference ratios using the proposed colors.

| Foreground | Background | Approximate ratio |
|---|---|---:|
| Primary text | Lightest composite of surface 1 over white | 12.0:1 |
| Secondary text | Same surface | 9.7:1 |
| Muted text | Same surface | 7.3:1 |
| Accent text | Same surface | 7.4:1 |
| Dark button text | Solid accent | 9.9:1 |
| Muted text | Lightest raised-hover composite | 5.0:1 |
| Control outline | Lightest raised-hover composite | 3.6:1 |

Use dark text on solid ochre backgrounds. White text on the accent fails the normal-text contrast requirement.

Additional rules:

- Normal text must maintain at least 4.5:1.
- Essential control boundaries and graphical indicators must maintain at least 3:1.
- Decorative separators may use the subtle border tokens.
- Never communicate state through color alone.
- Verify contrast over bright historical maps, pale satellite tiles and dark terrain.
- Apply a dark halo behind focus indicators that sit directly over the map.

### 3.4. Typography

| Usage | Size | Weight | Line height |
|---|---:|---:|---:|
| Application title | 18 px | 600 | 24 px |
| Dialog title | 18 px | 600 | 24 px |
| Welcome title | 18 px | 600 | 24 px |
| Search input | 16 px | 400 | 24 px |
| Active layer title | 16 px | 600 | 20 px |
| Category heading | 15 px | 600 | 20 px |
| Layer name | 14 px | 500 | 20 px |
| Button | 14 px | 600 | 20 px |
| Compact action | 13 px | 600 | 18 px |
| Secondary metadata | 12 px | 400 | 16 px |
| Year | 14 px | 600 | 20 px |
| Opacity value | 14 px | 600 | 20 px |

Use `font-variant-numeric: tabular-nums` for years, percentages, counts and scales.

Keep `<html lang="tr">`. Use Turkish-aware casing and sorting.

Test these strings in every target browser:

```text
I  İ  ı  i  Ç  ç  Ğ  ğ  Ö  ö  Ş  ş  Ü  ü
Kızılay
Sıhhiye
Gazi Merkez Çiftlikleri
Başlangıç görünümüne dön
Karşılaştırmayı kapat
```

Avoid uppercase section headings and unnecessary tracking.

### 3.5. Surface hierarchy

| Component | Surface | Radius | Blur |
|---|---|---:|---|
| Search | 1 | 12 px | Small |
| Map control groups | 1 | 12 px | Small |
| Desktop panel | 1 | 16 px | Medium |
| Bottom sheet | 2 | 20 px top corners | Medium |
| Timeline | 2 | 16 px desktop, 20 px mobile top corners | Medium |
| Search results | 2 | 12 px | Medium |
| Menu | 2 | 12 px | Medium |
| Dialog | 3 | 16 px | Large |
| Toast | 3 | 12 px | Small |
| Primary button | Solid accent | 8 px | None |
| Secondary button | Raised | 8 px | None |
| Selected row | Accent tint | 8 px | None |

Use blur only on the outer surface. Nested controls inherit their containing surface.

### 3.6. Icon system

`mapui/package.json` contains no icon library. The project already uses several manually written SVGs alongside MapLibre icons, CSS arrows and text glyphs.

Create:

```text
src/components/Map/icons.js
src/components/Map/Icon.jsx
```

Use a consistent Lucide-style outline set with these properties:

```jsx
<svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
>
    {/* Static icon geometry */}
</svg>
```

If importing actual Lucide path definitions, retain their applicable license notice.

`icons.js` should expose static geometry reusable by React components and the DOM-based `MapControls.js`.

| Function | Icon |
|---|---|
| Layers | Layers |
| Search | Search |
| Share | Share2 |
| Close | X |
| Information | Info |
| Zoom | Plus, Minus |
| North | Navigation arrow |
| Location | LocateFixed |
| Fullscreen | Maximize, Minimize |
| Home | House |
| Flat view | Square stacked over horizontal line |
| Labels | Tags |
| More | Ellipsis |
| Timeline | History |
| Compare | Columns2 |
| Divider | ChevronLeft, ChevronRight |
| Filter | SlidersHorizontal |
| Opacity | Blended circle |
| Bring forward | BringToFront |
| Layer extent | ScanSearch |
| Loading | LoaderCircle |
| Error | CircleAlert |
| Retry | RotateCw |
| Success | Check |

Remove text-based `×`, `‹`, `›` and `⋯` graphics from buttons.

MapLibre's compass must retain its live bearing transform and interaction behavior.

---

## 4. Responsive layout

### 4.1. Breakpoints

Keep the existing breakpoint decision in `src/utils/viewport.js`.

```js
function isSheetViewport(width, height) {
    return width < 768 ||
        (width < 1024 && height > width);
}
```

| Viewport | Layout |
|---|---|
| 320 × 568 | Sheet |
| 375 × 667 | Sheet |
| 390 × 844 | Sheet |
| 430 × 932 | Sheet |
| 667 × 375 | Sheet |
| 768 × 1024 | Sheet |
| 820 × 1180 | Sheet |
| 900 × 1200 | Sheet |
| 768 × 600 | Panel |
| 844 × 390 | Panel |
| 1024 × 768 | Panel |
| 1440 × 900 | Panel |
| 1920 × 1080 | Panel |

The preview reservation uses an independent width threshold of 900 px.

### 4.2. Geometry model

Continue using `computeLayout()` in `src/utils/layoutRects.js` as the sole source of cross-component geometry.

Define the following measurements in CSS pixels.

```text
W = visual viewport width
H = visual viewport height

L = safe-area-inset-left
R = safe-area-inset-right
B = safe-area-inset-bottom

T = safe-area-inset-top
    + preview top inset when W < 900

U = H - T - B

M = 8 in sheet layout
M = 12 in panel layout

Y = T + M
```

Read safe-area values through computed pixel measurements on a dedicated invisible CSS probe. Do not parse unresolved `env()` or `calc()` expressions with `parseFloat()`.

Publish the resulting dimensions to `.mapApp` once.

Avoid adding safe areas again in individual component styles.

### 4.3. Full-screen application boundary

Add `viewport-fit=cover` to `mapui/index.html`.

```html
<meta
  name="viewport"
  content="width=device-width, initial-scale=1, viewport-fit=cover"
/>
```

Apply:

```css
html,
body,
#root,
#wrapper,
#page-content-wrapper {
    width: 100%;
    height: 100%;
    margin: 0;
    overflow: hidden;
    overscroll-behavior: none;
}

.mapApp {
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100vh;
    height: 100dvh;
    overflow: hidden;
    overflow: clip;
    overscroll-behavior: none;
}

.mapContainer {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
}
```

When `visualViewport` is available, synchronize the application's visible height and offset with it during resize, rotation and virtual-keyboard changes.

Never use document scrolling to reveal a layer row, dialog or sheet control.

### 4.4. Preview environment

#### Width below 900 px

Reserve the preview host's top strip using `--app-top-inset`.

- All top controls begin below the strip and the top device inset.
- The strip is excluded from usable sheet height.
- The comparison labels, divider handle and popovers respect the same geometry.
- The production default remains `0px`.

#### Width of 900 px and above

Reserve this rectangle unconditionally:

```js
{
    x: 0,
    y: height - 56,
    width: 220,
    height: 56
}
```

Maintain an additional 12 px horizontal clearance.

Keep the desktop panel, timeline, welcome card, logo, sheet, toast and interactive controls outside this rectangle.

For portrait tablets between 900 and 1023 px, shift the centered sheet right when necessary.

### 4.5. Sheet-layout positions

| Element | Position | Size |
|---|---|---|
| Share | `left: L + 8`, `top: Y` | 44 × 44 |
| Search | `left: L + 60`, `top: Y` | `min(420, W-L-R-124)` × 44 |
| Control rail | `right: R + 8`, `top: Y` | 44 × 228 normally |
| Bottom sheet | Bottom-aligned, horizontally centered | Maximum width 560 |
| Welcome | Same horizontal anchor as sheet | 156 + B high |
| Timeline | Same horizontal anchor as sheet | 112 + B high |
| Mapbox logo | `left: L + 8` | 88 × 23 graphic inside a 44 px target |
| Attribution | `right: R + 8` | 44 × 44 compact control |
| Scale | Hidden | — |
| Toast | Below top controls | Maximum width 420 |

Sheet width and horizontal position:

```js
const minLeft = width >= 900
    ? Math.max(safeLeft, 232)
    : safeLeft;

const dockWidth = Math.min(
    560,
    width - minLeft - safeRight
);

const dockLeft = Math.min(
    width - safeRight - dockWidth,
    Math.max(
        minLeft,
        Math.round((width - dockWidth) / 2)
    )
);
```

At 390 px, the sheet occupies the full width.

At 768 px, the sheet is 560 px wide and starts at x = 104.

The tablet sheet uses the same content density as the phone sheet.

### 4.6. Panel-layout positions

| Element | Position | Size |
|---|---|---|
| Closed `Katmanlar` button | `left: L + 12`, `top: Y` | 120 × 44 |
| Open layer panel | `left: L + 12`, `top: Y` | 300 px wide |
| Search, panel closed | `left: L + 144` | Maximum 420 × 44 |
| Search, panel open | `left: L + 324` | Maximum 420 × 44 |
| Share | `right: R + 68`, `top: Y` | 44 × 44 |
| Control rail | `right: R + 12`, `top: Y` | 44 × 368 |
| Comparison exit | 12 px after search | 184 × 44 |
| Timeline entry | Bottom-center of usable map | 120 × 44 |
| Timeline open | Bottom-center of usable map | Maximum 760 × 112 |
| Welcome | Bottom-center of usable map | 360 × 156 |
| Closed-panel active summary | Bottom-center of usable map | Maximum 440 × 60 |
| Toast | Centered in usable map below top controls | Maximum 420 px wide |

The desktop layer panel initially remains closed.

Its maximum height is:

```js
const panelBottomReserve = width >= 900
    ? Math.max(68, safeBottom + 56)
    : safeBottom + 56;

const panelMaxHeight =
    height - topRowY - panelBottomReserve;
```

The actual height follows content until it reaches that maximum.

Search width:

```js
const controlsLeft = width - safeRight - 12 - 44;
const shareLeft = controlsLeft - 12 - 44;
const searchRight = shareLeft - 12;

const compareReserve = compareActive ? 196 : 0;

const searchWidth = Math.min(
    420,
    searchRight - searchLeft - compareReserve
);
```

Entering comparison closes the panel. This preserves sufficient space for search and comparison controls on landscape tablets.

### 4.7. Bottom placement and credits

Define the current bottom occupation once.

```js
const bottomOccupied = sheetMode
    ? welcomeVisible
        ? welcomeHeight
        : timelineOpen
            ? timelineHeight
            : sheetHeight
    : safeBottom;

const bottomEdge = height - bottomOccupied;
```

#### Sheet layout

- Credit target row begins at `bottomEdge - 48`.
- Credit targets are 44 px high.
- Leave 4 px before the bottom surface.
- Vertically center the logo graphic inside its target.
- Keep attribution compact on all sheet-layout widths.
- Align the credits to the viewport edges, including when the tablet sheet is narrower.

#### Panel layout

- Place the logo at x = 232 when preview space is reserved.
- Otherwise place it at x = `L + 12`.
- Anchor the logo and attribution targets within the bottom 48 px.
- Use expanded attribution when the measured content fits.
- Fall back to the accessible compact attribution control when it does not fit.
- Position the scale at `right: R + 12`, `bottom: B + 56`.
- Maximum scale width is 110 px.
- Hide scale when usable height is below 700 px.

Preserve Mapbox, OpenStreetMap, Maxar, MapLibre, project-author and dynamically added gazetteer attribution.

Respect provider names and required attribution content. Localize application-owned labels and accessibility text.

#### Desktop bottom controls

```js
const bottomGap = usableHeight >= 700 ? 84 : 56;
const bottomControlEdge = height - safeBottom - bottomGap;
```

The timeline, active summary or welcome surface ends at `bottomControlEdge`.

Only one of these surfaces occupies that anchor.

### 4.8. Collision policy

Use one shared placement policy, evaluated in this order.

1. Device safe areas and preview exclusions.
2. Visible bottom surface and credits.
3. Search, layer trigger and share.
4. Comparison labels and divider handle.
5. Map control groups.
6. Timeline and contextual actions.
7. Settings popovers and transient feedback.

When available space decreases:

1. Collapse secondary map controls into `Diğer`.
2. Collapse the navigation group into zoom-only controls.
3. Reduce the control rail to a single `Diğer` button.
4. Hide the rail while a full sheet or blocking dialog is open.
5. Move transient notices into the active surface if no unobstructed toast position exists.

Do not shrink touch targets below 44 px.

---

## 5. Wireframes

The following wireframes describe placement and hierarchy. Text inside square brackets represents an interactive control. The map fills every unoccupied area.

### 5.1. Mobile — 390 × 844

#### A. First visit

```text
┌─────────────────────────────────────┐
│ [↗] [⌕ Mahalle, semt veya yer ara] [+]│
│                                 [−] │
│                                 [↑] │
│                                     │
│                                 [◎] │
│                                 [•••]│
│                                     │
│                                     │
│              HARİTA                 │
│                                     │
│                                     │
│                                     │
│                                     │
│ Mapbox                          [i] │
├─────────────────────────────────────┤
│ Ankara'nın geçmişini keşfet     [×] │
│ Eski haritaları ve hava             │
│ fotoğraflarını bugünle karşılaştır. │
│ [1934 Kızılay'ı keşfet] [Haritaya başla]│
└─────────────────────────────────────┘
```

Welcome surface begins at y = 688.

#### B. Idle map

```text
┌─────────────────────────────────────┐
│ [↗] [⌕ Mahalle, semt veya yer ara] [+]│
│                                 [−] │
│                                 [↑] │
│                                     │
│                                 [◎] │
│                                 [•••]│
│                                     │
│                                     │
│                                     │
│              HARİTA                 │
│                                     │
│                                     │
│                                     │
│                                     │
│                                     │
│ Mapbox                          [i] │
├─────────────────────────────────────┤
│                ━━━━                 │
│ [▱ Katmanlar                 ↑] [◷ Yıllar]│
└─────────────────────────────────────┘
```

The idle sheet begins at y = 780. No disabled compare button or empty-state paragraph.

#### C. Half-open sheet

```text
┌─────────────────────────────────────┐
│ [↗] [⌕ Mahalle, semt veya yer ara] [+]│
│                                 [−] │
│                                 [↑] │
│                                 [◎] │
│                                 [•••]│
│                                     │
│              HARİTA                 │
│                                     │
│ Mapbox                          [i] │
├─────────────────────────────────────┤
│                ━━━━                 │
│ Katmanlar                   [↑] [↓] │
│ ─────────────────────────────────── │
│ [▧ Haritalar               13    ›] │
│ [▤ Planlar                 13    ›] │
│ [◉ Hava fotoğrafları       11    ›] │
│ ─────────────────────────────────── │
│ Hızlı seçim                         │
│ [1934  Kızılay · Hava fotoğrafı  i] │
│ [1940  Ankara haritası           i] │
└─────────────────────────────────────┘
```

Sheet height 380 px. Top edge y = 464.

#### D. Full sheet

```text
┌─────────────────────────────────────┐
│ [↗] [⌕ Mahalle, semt veya yer ara]     │
│              HARİTA                 │
│ Mapbox                          [i] │
├─────────────────────────────────────┤
│                ━━━━                 │
│ Katmanlar                   [↓] [×] │
│ ─────────────────────────────────── │
│ [▧ Haritalar               13    ⌄] │
│                                     │
│ [1924] Ankara haritası      [i] [ ] │
│ [1924] Orijinal harita      [i] [ ] │
│ [1929] Gazi Çiftlikleri     [i] [ ] │
│ [1934] Ankara haritası      [i] [ ] │
│ [1940] Ankara haritası      [i] [ ] │
│ [1960] Ankara haritası      [i] [ ] │
│ [~1960] 1960'lar            [i] [ ] │
│ [1967] Ankara haritası      [i] [ ] │
│ [1972] Ankara haritası      [i] [ ] │
│             ...                     │
│ [▤ Planlar                 13    ›] │
│ [◉ Hava fotoğrafları       11    ›] │
└─────────────────────────────────────┘
```

Sheet height 675 px. Top edge y = 169. The header stays fixed and the list scrolls internally.

#### E. Active layer

```text
┌─────────────────────────────────────┐
│ [↗] [⌕ Mahalle, semt veya yer ara] [+]│
│                                 [−] │
│                                 [↑] │
│                                 [◎] │
│                                 [•••]│
│                                     │
│                                     │
│          1940 HARİTASI              │
│                                     │
│                                     │
│                                     │
│ Mapbox                          [i] │
├─────────────────────────────────────┤
│                ━━━━                 │
│ 1940 · Harita               [i] [×] │
│ Görünürlük ━━━━━━━━━━━●─────    %75 │
│ [Katmanlar] [Karşılaştır] [Yıllar]  │
└─────────────────────────────────────┘
```

Active sheet begins at y = 692.

#### F. Layer information

```text
┌─────────────────────────────────────┐
│                                     │
│              HARİTA                 │
│                                     │
│            Hafif karartma           │
│                                     │
│                                     │
├─────────────────────────────────────┤
│ 1940 · Harita                   [×] │
│                                     │
│ Kategori          Haritalar         │
│ Yıl               1940              │
│                                     │
│ [Orijinal görüntüyü aç         ↗]   │
│ [Kaynak ayrıntıları            ⌄]   │
│                                     │
│ ⓘ Eski haritalarda günümüzle        │
│   küçük konum farkları olabilir.    │
│                                     │
│ [             Kapat              ]  │
└─────────────────────────────────────┘
```

The dialog replaces the visible bottom controls while open.

#### G. Swipe comparison

```text
┌─────────────────────────────────────┐
│ [↗] [⌕ Mahalle, semt veya yer ara] [+]│
│ [Geçmiş · 1940] │     [Bugün]   [−] │
│                 │               [↑] │
│                 │               [◎] │
│                 │               [•••]│
│                 │                   │
│                 │                   │
│   1940        (‹│›)      BUGÜN      │
│                 │                   │
│                 │                   │
│                 │                   │
│ Mapbox          │               [i] │
├─────────────────────────────────────┤
│                ━━━━                 │
│ 1940 · Harita               [i] [×] │
│ Görünürlük ━━━━━━━━━━━━━━━━●   %100 │
│ [Katmanlar] [Bitir]       [Yıllar]  │
└─────────────────────────────────────┘
```

At a 50% comparison position, the handle center is approximately `(195, 366)`.

#### H. Search

```text
┌─────────────────────────────────────┐
│ [↗] [⌕ kizilay                ×] [+]│
│     ┌──────────────────────────┐[−] │
│     │ ◉ Kızılay                │[↑] │
│     │   Semt · Çankaya         │    │
│     └──────────────────────────┘[◎] │
│                                 [•••]│
│                                     │
│              HARİTA                 │
│                                     │
│                                     │
│                                     │
│ Mapbox                          [i] │
├─────────────────────────────────────┤
│ [Katmanlar                    ↑] [Yıllar]│
└─────────────────────────────────────┘
```

#### I. Timeline

```text
┌─────────────────────────────────────┐
│ [↗] [⌕ Mahalle, semt veya yer ara] [+]│
│                                 [−] │
│                                 [↑] │
│                                 [◎] │
│                                 [•••]│
│                                     │
│              HARİTA                 │
│                                     │
│                                     │
│                                     │
│                                     │
│ Mapbox                          [i] │
├─────────────────────────────────────┤
│ [☷] [1934 · Kızılay ⌄] [Karşılaştır] [×]│
│ [‹]  …1932  [●1934 ²]  1936…   [›] │
└─────────────────────────────────────┘
```

Timeline begins at y = 732. There is no second bottom sheet or separate closing pill beneath it.

### 5.2. Desktop — 1440 × 900

#### A. First visit

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ [▱ Katmanlar] [⌕ Mahalle, semt veya yer ara        ]          [↗]  [+] │
│                                                                     [−] │
│                                                                     [↑] │
│                                                                         │
│                                                                     [◎] │
│                                                                     [⛶] │
│                                                                         │
│                            HARİTA                                   [⌂] │
│                                                                     [◇] │
│                                                                     [•••]│
│                                                                         │
│                 ┌───────────────────────────────────┐                   │
│                 │ Ankara'nın geçmişini keşfet   [×] │                   │
│                 │ Eski haritaları bugünle karşılaştır.│                  │
│                 │ [1934 Kızılay'ı keşfet] [Haritaya başla]│              │
│                 └───────────────────────────────────┘                   │
│                                                                  ├1 km┤ │
│ [Sürüm alanı]    Mapbox                          Harita kaynakları       │
└──────────────────────────────────────────────────────────────────────────┘
```

#### B. Idle map

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ [▱ Katmanlar] [⌕ Mahalle, semt veya yer ara        ]          [↗]  [+] │
│                                                                     [−] │
│                                                                     [↑] │
│                                                                     [◎] │
│                                                                     [⛶] │
│                                                                         │
│                                                                     [⌂] │
│                            HARİTA                                   [◇] │
│                                                                     [•••]│
│                                                                         │
│                                                                         │
│                                                                         │
│                              [◷ Yıllar]                                 │
│                                                                  ├1 km┤ │
│ [Sürüm alanı]    Mapbox                          Harita kaynakları       │
└──────────────────────────────────────────────────────────────────────────┘
```

#### C. Open panel

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ ┌──────────────────────┐ [⌕ Mahalle, semt veya yer ara]       [↗]  [+] │
│ │ Harita Ankara [i] [×]│                                           [−] │
│ ├──────────────────────┤                                           [↑] │
│ │ ▧ Haritalar    13  › │                                           [◎] │
│ │ ▤ Planlar      13  › │                                           [⛶] │
│ │ ◉ Hava fot.    11  › │                                               │
│ └──────────────────────┘                                           [⌂] │
│                                                                     [◇] │
│                             HARİTA                                  [•••]│
│                                                                         │
│                                                                         │
│                              [◷ Yıllar]                                 │
│                                                                  ├1 km┤ │
│ [Sürüm alanı]    Mapbox                          Harita kaynakları       │
└──────────────────────────────────────────────────────────────────────────┘
```

#### D. Active layer

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ ┌──────────────────────┐ [⌕ Mahalle, semt veya yer ara]       [↗]  [+] │
│ │ Harita Ankara [i] [×]│                                           [−] │
│ ├──────────────────────┤                                           [↑] │
│ │ Açık katmanlar    1  │                                               │
│ │ 1940 · Harita [i] [×]│                                           [◎] │
│ │ Görünürlük ━━━● %75 │                                           [⛶] │
│ │ [Karşılaştır] [◎][•••]│                                               │
│ ├──────────────────────┤                1940 HARİTASI               [⌂] │
│ │ ▧ Haritalar    13  ⌄ │                                           [◇] │
│ │ 1924 Harita   [i] [ ]│                                           [•••]│
│ │ 1934 Harita   [i] [ ]│                                               │
│ │ 1940 Harita   [i] [✓]│                                               │
│ │ 1960 Harita   [i] [ ]│                                               │
│ │         ...          │                                               │
│ └──────────────────────┘      [◷ Yıllar]                                │
│                                                                  ├1 km┤ │
│ [Sürüm alanı]    Mapbox                          Harita kaynakları       │
└──────────────────────────────────────────────────────────────────────────┘
```

#### E. Layer information

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ [Katmanlar] [⌕ Ara                              ]             [↗]  [+] │
│                                                                         │
│                                                                         │
│                     ┌─────────────────────────────┐                     │
│                     │ 1940 · Harita           [×] │                     │
│                     │                             │                     │
│                     │ Kategori        Haritalar   │                     │
│                     │ Yıl             1940        │                     │
│                     │                             │                     │
│                     │ Orijinal görüntüyü aç    ↗  │                     │
│                     │ Kaynak ayrıntıları       ⌄  │                     │
│                     │ ⓘ Konum farkları olabilir. │                     │
│                     └─────────────────────────────┘                     │
│                                                                         │
│ [Sürüm alanı]    Mapbox                          Harita kaynakları       │
└──────────────────────────────────────────────────────────────────────────┘
```

#### F. Swipe comparison

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ [Katmanlar] [⌕ Mahalle, semt veya yer ara] [× Karşılaştırmayı kapat] [↗][+]│
│ [Geçmiş · 1940]                   │                       [Bugün]   [−] │
│                                   │                                 [↑] │
│                                   │                                 [◎] │
│                                   │                                 [•••]│
│                                   │                                     │
│                                   │                                     │
│             1940                (‹│›)                 BUGÜN             │
│                                   │                                     │
│                                   │                                     │
│                                   │                                     │
│                                   │                                     │
│                              [◷ Yıllar]                                 │
│                                                                  ├1 km┤ │
│ [Sürüm alanı]    Mapbox                          Harita kaynakları       │
└──────────────────────────────────────────────────────────────────────────┘
```

#### G. Search results

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ [Katmanlar] [⌕ kizilay                         ×]             [↗]  [+] │
│             ┌──────────────────────────────────┐                     [−] │
│             │ ◉ Kızılay                        │                     [↑] │
│             │   Semt · Çankaya                 │                         │
│             └──────────────────────────────────┘                     [◎] │
│                                                                     [⛶] │
│                                                                         │
│                              HARİTA                                 [⌂] │
│                                                                     [◇] │
│                                                                     [•••]│
│                                                                         │
│                              [◷ Yıllar]                                 │
│                                                                  ├1 km┤ │
│ [Sürüm alanı]    Mapbox                          Harita kaynakları       │
└──────────────────────────────────────────────────────────────────────────┘
```

#### H. Timeline and comparison together

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ [Katmanlar] [⌕ Mahalle, semt veya yer ara] [× Karşılaştırmayı kapat] [↗][+]│
│ [Geçmiş · 1934 Kızılay]           │                       [Bugün]   [−] │
│                                   │                                 [↑] │
│                                   │                                 [◎] │
│                                   │                                 [•••]│
│                                   │                                     │
│                                 (‹│›)                                   │
│                                   │                                     │
│                                   │                                     │
│            ┌──────────────────────────────────────────────┐             │
│            │ [☷ Tümü]  1934 · Kızılay · Hava fotoğrafı [×]│             │
│            │ [‹] 1929  ~1930  1932  [1934 ²]  1936  1937 [›]│           │
│            └──────────────────────────────────────────────┘             │
│                                                                  ├1 km┤ │
│ [Sürüm alanı]    Mapbox                          Harita kaynakları       │
└──────────────────────────────────────────────────────────────────────────┘
```

---

## 6. Component specifications

### 6.1. Shared buttons

| Property | Primary | Secondary | Icon-only |
|---|---|---|---|
| Height | 44 px | 44 px | 44 px |
| Minimum width | 88 px | 44 px | 44 px |
| Horizontal padding | 16 px | 12 px | 0 |
| Radius | 8 px | 8 px | 8 px |
| Font | 14/20, 600 | 14/20, 600 | — |
| Background | Accent | Raised | Transparent |
| Foreground | Text on accent | Primary | Secondary |
| Hover | Accent hover | Raised hover | Subtle hover |
| Pressed | Accent strong | Pressed surface | Raised hover |
| Focus | Shared focus ring | Shared focus ring | Shared focus ring |

Use an inset ring for controls within clipped groups.

Disabled controls use native `disabled`, the disabled surface and the disabled text token. Remove dashed borders and aggressive opacity reductions.

Omit actions that have no meaningful use in the current state.

Loading buttons retain their exact dimensions and use `aria-busy="true"`.

### 6.2. Search bar

**Files:** `SearchBox.jsx`, `SearchBox.css`

#### Field

| Property | Value |
|---|---|
| Height | 44 px |
| Maximum width | 420 px |
| Radius | 12 px |
| Background | Surface 1 |
| Left padding | 12 px |
| Search icon | 20 px |
| Icon-to-text gap | 8 px |
| Clear target | 44 × 44 |
| Input type | Text |
| Input size | 16 px |
| Placeholder | `Mahalle, semt veya yer ara` |
| Accessible name | `Ankara'da yer ara` |

For widths below 260 px, shorten the visible placeholder to `Yer ara`. Retain the full accessible name.

The focused field receives a 2 px accent outline and dark outer halo. Its dimensions remain unchanged.

#### Results list

- Position 8 px below the input.
- Match the input's horizontal edges.
- Use surface 2 with 12 px radius.
- Outer padding 4 px.
- Each result has a minimum height of 56 px.
- Maximum visible height is the smaller of 320 px and 40% of usable viewport height, further limited by available collision-free space.
- Support internal vertical scrolling.
- Display up to 12 results, preserving the existing search limit.

Result hierarchy:

```text
┌──────────────────────────────────┐
│ ◉  Kızılay                       │
│    Semt · Çankaya                │
├──────────────────────────────────┤
│ ◉  Kızılay Mahallesi             │
│    Mahalle · Çankaya             │
└──────────────────────────────────┘
```

Use `placeContext(place)` for the context line. Display only context present in the loaded data.

Selected result:

- Accent tint background.
- 3 px inset accent line.
- Primary text remains light.
- No separate bright outline around every row.

#### Loading, empty and error copy

| State | Turkish copy |
|---|---|
| Core data loading | `Yer adları yükleniyor…` |
| Street data loading | `Sokaklar aranıyor…` |
| No matching result | `“{query}” için yer bulunamadı.` |
| Core data error | `Yer adları yüklenemedi.` |
| Retry | `Tekrar dene` |
| Street data unavailable | `Sokak sonuçları şu anda gösterilemiyor.` |

Retain the current lazy-loaded core and street gazetteer, Turkish character normalization, 80 ms search debounce and OSM attribution callback.

Display available core results immediately while street data loads.

#### Selected place

After selection:

1. Close the listbox.
2. Dismiss the virtual keyboard.
3. Move the camera using the existing place-type zoom behavior.
4. Display a 24 px ochre map pin with a dark outline and light center.
5. Show a compact selected-place panel below search.
6. Offer available historical imagery.

```text
Kızılay · Çankaya                  [×]
Bu konumdaki görüntüler

[1924] [1934] [1940] [1967] [›]
```

Use one horizontally scrollable row of 44 px targets.

Maximum selected-place surface height is 152 px at default text size.

Preserve `chipLabelFor()`, `countYears()` and coverage filtering.

When coverage is unknown, show a small `?` indicator with the accessible description `Bu konumu kapsayıp kapsamadığı bilinmiyor.`

Add `Bugün` as the final choice.

A new search hides the selected-place panel until the search is canceled or resolved.

Selecting a historical result dismisses the result panel while keeping the map marker visible.

#### Keyboard and accessibility

Preserve:

- `role="combobox"`
- `aria-expanded`
- `aria-controls="place-search-listbox"`
- `aria-activedescendant`
- `role="listbox"`
- `role="option"`

Arrow keys move through results. Enter selects. Escape dismisses results. Bring the active result into view inside `.searchList`.

Use a single polite status announcement for result count and loading failure.

### 6.3. Map control cluster

**Files:** `MapControls.js`, `MapControls.css`

Replace white control groups with dark glass groups matching the search field.

Every individual control is 44 × 44 px. Icons are 20 px, with a 22 px compass.

Use a 1 px subtle divider inside groups and an 8 px gap between groups.

#### Desktop default

```text
┌────┐
│ +  │
├────┤
│ −  │
├────┤
│ ↑  │
└────┘

┌────┐
│ ◎  │
├────┤
│ ⛶  │
└────┘

┌────┐
│ ⌂  │
├────┤
│ ◇  │
├────┤
│ •••│
└────┘
```

Total height:

```text
8 × 44 + 2 × 8 = 368 px
```

#### Mobile default and comparison mode

```text
┌────┐
│ +  │
├────┤
│ −  │
├────┤
│ ↑  │
└────┘

┌────┐
│ ◎  │
├────┤
│ •••│
└────┘
```

Total height:

```text
5 × 44 + 8 = 228 px
```

#### Short-screen variants

| Available height | Variant | Height |
|---:|---|---:|
| 368 px or more, desktop browsing | Complete | 368 px |
| 228 px or more | Compact | 228 px |
| 140–227 px | Zoom group and `Diğer` | 140 px |
| 44–139 px | `Diğer` only | 44 px |
| Below 44 px | Temporarily hidden | 0 px |

While comparing, the rail must end at least 8 px above the divider's 56 px hit rectangle. This ensures the handle can reach the right edge.

#### Diğer menu

Width 248 px, constrained by available screen width. Surface 2, 12 px radius, 4 px padding. Each item has a minimum height of 48 px.

Open 8 px to the left of the rail and clamp vertically to the usable map.

Include all tools omitted by the selected rail variant.

```text
Tam ekran
Başlangıç görünümüne dön
Düz görünüm
Güncel yer isimleri
Harita Ankara nedir?
```

Use the existing Turkish control labels and locale values.

Retain the native MapLibre controls for zoom, north, location and fullscreen. Preserve their event handlers, active states, tooltips, geolocation tracking and accessibility behavior.

When moving native tools into overflow, reparent the original control nodes or invoke the original public control behavior through a labeled proxy. Avoid duplicate independent map controls.

Only genuine toggles receive `aria-pressed`.

### 6.4. Present-day labels

**Files:** `LabelsControl.jsx`, `LabelsControl.css`

When enabled, show a compact 44 px-high control below the search field.

```text
[✓ Güncel yer isimleri    Ayarlar]
```

- Maximum width 240 px.
- Settings popover width 280 px.
- Settings rows are 44 px high.
- Use surface 2 and a 12 px radius.
- Maintain all existing label group toggles.

Settings explanation:

> Bu isimler günümüze aittir. Eski haritalardaki yazıların üzerini kapatabilir.

Retain the attribution for place and street data.

During comparison, place the notice below the comparison labels with an 8 px gap. When space is insufficient, expose the setting in `Diğer` and keep its active indicator visible there.

### 6.5. Desktop layer panel

**Files:** `Map.jsx`, `Map.css`, `LayerPanel.jsx`

#### Closed state

```text
[▱ Katmanlar]
```

- Width 120 px.
- Height 44 px.
- Radius 12 px.
- Surface 1.
- Accessible expansion relationship with `#mapSidePanel`.

Show an active count when layers are open. Compact the internal spacing to fit the same width.

#### Open state

- Width 300 px.
- Radius 16 px.
- Surface 1.
- Header height 60 px.
- Header horizontal padding 12 px.
- Body padding 8 px.
- Scrollable body with a fixed header.

Header:

```text
Harita Ankara             [i] [×]
```

Remove the introductory paragraph from the permanent header.

The information button opens the existing About dialog.

Place sharing in the fixed top-right toolbar. Its position remains stable when the panel opens and closes.

When no layers are open, begin immediately with:

```text
Haritalar                 13   ›
Planlar                   13   ›
Hava fotoğrafları         11   ›
```

Hide the empty active-layers section and `Tümünü kapat`.

#### Category rows

- Height 52 px.
- Horizontal padding 12 px.
- Category icon 20 px.
- Icon-to-label gap 12 px.
- Count uses secondary text.
- Chevron 16 px aligned right.
- Hover uses subtle hover surface.
- Expanded header uses medium emphasis and a downward chevron.

If a category contains active layers, display a small filled count indicator with an accessible label such as `2 katman açık`.

Retain `react-accessible-accordion`.

### 6.6. Layer rows

**Files:** `LayerItem.jsx`, `LayerPanel.jsx`, `Map.css`

Default row structure:

```text
┌─────────────────────────────────────┐
│ [1934]  Kızılay             [i] [ ] │
│         Hava fotoğrafı              │
└─────────────────────────────────────┘
```

| Property | Value |
|---|---|
| Minimum height | 60 px |
| Horizontal padding | 8 px |
| Vertical padding | 4 px |
| Year column | 56 px |
| Year badge | 52 × 28 px |
| Column gap | 8 px |
| Information target | 44 × 44 px |
| Checkbox target | 44 × 44 px |
| Checkbox graphic | 20 × 20 px |
| Row radius | 8 px |

The full label area toggles the checkbox.

Preserve the native `<input type="checkbox">` and its registered ref.

For bare-year entries, construct a readable presentation title from the verified category.

| Catalog entry | Visible title |
|---|---|
| `1940` in Haritalar | `1940 · Harita` |
| `1950` in Planlar | `1950 · Plan` |
| `2018` in Hava fotoğrafları | `2018 · Hava fotoğrafı` |
| `1934 Kızılay` | `1934 · Kızılay` |
| `~1928 Jansen — genel plan` | `~1928 · Jansen genel plan` |
| Unknown year | Original short name with `Tarihi bilinmiyor` metadata |

Avoid printing the year twice.

Within a category, omit the secondary category line if it repeats the immediately visible heading. Use the extra line for the descriptive name or exceptional status.

Sort a copied presentation array by year, with undated layers last. Retain the catalog's original order within a year.

#### Selection states

| State | Appearance |
|---|---|
| Off | Transparent row, empty checkbox |
| Hover | Subtle hover surface |
| Selected | Accent tint, checked control |
| Top of multiple layers | 3 px accent line on the left |
| Loading | 16 px loader and `Yükleniyor…` |
| Partial | Warning icon and `Kısmen yüklendi` |
| Failed | Danger icon, error message and retry |
| Disabled during map startup | Disabled input and muted label |

Remove the opacity slider and comparison button from catalog rows. Their canonical location is the active-layer interface.

#### Thumbnails

Do not load thumbnails in the initial catalog implementation.

The current data contains original image links rather than a complete set of lightweight, uniformly cropped thumbnails. Requesting the originals would introduce substantial loading and rendering costs.

Use category icons, year badges and descriptive names.

### 6.7. Active layers and ordering

**File:** `ActiveLayers.jsx`

Present the active layer above the catalog when the panel or full sheet is open.

```text
Açık katmanlar (2)          Tümünü kapat

1940 · Harita             [i] [×]
Görünürlük ━━━━━━━━━●─────    %75
[Karşılaştır]          [◎] [•••]

1934 · Kızılay             [↑] [×]
Hava fotoğrafı · %100
```

#### Single active layer

- No `En üstte` badge.
- No disabled bring-forward button.
- No persistent green `Aktif` label.
- Show the layer name, information, close, visibility and compare actions.

#### Multiple active layers

- Render the list in top-first order using `[...openLayers].reverse()`.
- Mark the top layer with a 3 px accent indicator and `En üstte` secondary text.
- Expand the top layer's controls.
- Show other layers as compact 60 px rows.
- Selecting a lower layer's name expands its controls.
- `Öne getir` moves the corresponding layer to the top without changing the map camera.
- Include `Yukarı taşı` and `Aşağı taşı` in the layer overflow menu for one-position reordering.
- Disable boundary actions only where applicable.
- Keep `Tümünü kapat` visible when two or more layers are open.

Retain the existing `bringToFront()` behavior. Implement one-step reorder with a pure array helper, `updateOpenLayers()` and `syncLayerOrder()`.

The stored order remains bottom-to-top. Keep labels above historical layers.

Announce reorder results:

```text
1940 en üste taşındı.
1934 Kızılay ikinci sıraya taşındı.
```

Do not require drag-and-drop for reordering. Explicit controls are easier to distinguish from sheet dragging and map movement.

#### Layer actions

| Action | Presentation |
|---|---|
| Compare | Primary text button |
| Zoom to coverage | ScanSearch icon button |
| Information | Info icon button |
| Close layer | X icon button |
| Additional actions | Ellipsis button |
| Bring forward | BringToFront icon and `Öne getir` |

For unknown extent, disable the zoom action and retain the existing explanation.

### 6.8. Opacity slider

**Files:** `ActiveLayers.jsx`, `MobileBottomSheet.jsx`, shared `OpacitySlider.jsx` and `OpacitySlider.css`

Create one reusable controlled component.

The visible label is **Görünürlük**. This communicates the effect of the control directly.

```text
Görünürlük  ━━━━━━━━━━━●────────  %65
```

| Property | Value |
|---|---|
| Row height | 44 px |
| Track height | 4 px |
| Track radius | 999 px |
| Fill color | `--accent` |
| Unfilled track | `--range-track-bg` |
| Thumb diameter | 20 px |
| Pressed thumb diameter | 24 px |
| Thumb border | 2 px dark |
| Value width | 44 px |
| Label width | 76 px |
| Gap | 8 px |
| Range | 0–100 |
| Step | 1 |

The input itself is 44 px high.

Use a native range input with customized WebKit and Firefox styling.

```jsx
<div className="opacityRow">
    <span className="opacityLabel">Görünürlük</span>

    <input
        className="slider"
        type="range"
        min="0"
        max="100"
        step="1"
        value={value}
        style={{ '--range-value': `${value}%` }}
        aria-label={`${layer.displayName} görünürlüğü`}
        aria-valuetext={`Yüzde ${value}`}
        onChange={event => {
            onChange(layer.id, Number(event.target.value));
        }}
    />

    <output className="opacityValue">%{value}</output>
</div>
```

```css
.opacityRow {
    display: grid;
    grid-template-columns: 76px minmax(0, 1fr) 44px;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    padding: 0;
}

.opacityLabel {
    color: var(--text-secondary);
    font-size: 13px;
}

.slider {
    display: block;
    appearance: none;
    -webkit-appearance: none;
    width: 100%;
    min-width: 0;
    height: 44px;
    margin: 0;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: pointer;
    touch-action: pan-y;
}

.slider::-webkit-slider-runnable-track {
    height: 4px;
    border-radius: 999px;
    background: linear-gradient(
        to right,
        var(--accent) 0%,
        var(--accent) var(--range-value, 100%),
        var(--range-track-bg) var(--range-value, 100%),
        var(--range-track-bg) 100%
    );
}

.slider::-moz-range-track {
    height: 4px;
    background: var(--range-track-bg);
    border-radius: 999px;
}

.slider::-moz-range-progress {
    height: 4px;
    background: var(--accent);
    border-radius: 999px;
}

.slider::-webkit-slider-thumb {
    appearance: none;
    -webkit-appearance: none;
    width: 20px;
    height: 20px;
    margin-top: -8px;
    background: var(--accent);
    border: 2px solid #191b1d;
    border-radius: 50%;
    box-shadow: var(--shadow-handle);
}

.slider::-moz-range-thumb {
    box-sizing: border-box;
    width: 20px;
    height: 20px;
    background: var(--accent);
    border: 2px solid #191b1d;
    border-radius: 50%;
    box-shadow: var(--shadow-handle);
}

.slider:active::-webkit-slider-thumb {
    transform: scale(1.2);
}

.slider:active::-moz-range-thumb {
    transform: scale(1.2);
}

.slider:focus-visible {
    outline: var(--focus-ring);
    outline-offset: 0;
    border-radius: 8px;
}

.opacityValue {
    width: 44px;
    margin: 0;
    color: var(--text-primary);
    font-size: 14px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    text-align: right;
}

@media (forced-colors: active) {
    .slider {
        appearance: auto;
        -webkit-appearance: auto;
    }
}
```

#### Interaction

- Update the map continuously while the user moves the slider.
- Coalesce rendering work to one update per animation frame where needed.
- Commit the final value on release.
- Never initiate a sheet drag or map gesture from the range.
- Do not animate the fill behind the user's finger.
- Preserve the existing rule that reopening a layer previously closed at 0% resets it to 100%.
- Preserve explicit 0% values restored from shared links.

At zero, change the visible label to `Gizli` and keep the value `%0`. Provide the accessible description `Katman açık, ancak görünmüyor.`

Avoid growing the compact sheet merely to explain zero opacity.

### 6.9. View mode switch

**Files:** `ViewModeSwitch.jsx`, `ViewModeSwitch.css`

Remove the permanent 2 × 2 blue mode grid.

Keep all four existing mode identifiers and URL behaviors.

| Existing mode | User-facing access |
|---|---|
| `normal` | `Katmanları göster` |
| `opacity` | `Saydamlığı ayarla` and visibility slider |
| `swipe` | `Karşılaştır` |
| `today` | `Yalnızca bugün` |

Place the full set in a `Görünüm` disclosure inside active-layer settings.

Use vertically arranged 44 px options with a current-selection checkmark.

Selecting `Saydamlığı ayarla` reveals and focuses the range control. If the selected layer is at 100%, initialize that explicit comparison action to 60%.

Opening `normal` restores ordinary layer rendering and preserves the user's stored opacity.

`Yalnızca bugün` hides historical imagery while retaining open-layer configuration. Show a compact `Katmanları göster` action to restore it.

Do not render view-mode controls when no historical layer is available.

### 6.10. Welcome surface

**Files:** `WelcomePanel.jsx`, `WelcomePanel.css`

Display once on a first visit. Preserve `WELCOME_SEEN_KEY`, valid shared-link suppression and `KIZILAY_1934_EXAMPLE`.

#### Copy

**Ankara'nın geçmişini keşfet**

Eski haritaları, planları ve hava fotoğraflarını bugünle karşılaştır.

Primary:

> 1934 Kızılay'ı keşfet

Secondary:

> Haritaya başla

#### Dimensions

| Property | Mobile | Desktop |
|---|---:|---:|
| Width | Sheet width | 360 px |
| Default height | 156 px + B | 156 px |
| Horizontal padding | 12 px | 16 px |
| Top padding | 12 px | 12 px |
| Title row | 44 px | 44 px |
| Description | 40 px | 40 px |
| Action gap above | 8 px | 8 px |
| Button height | 44 px | 44 px |
| Bottom padding | 8 px + B | 8 px |

Use side-by-side actions where they fit. Below 360 px or under enlarged text, allow the actions to stack and remeasure the surface.

The mobile welcome surface replaces the idle sheet.

The desktop welcome surface replaces the timeline trigger.

The secondary action dismisses the introduction. The information remains accessible through `Diğer → Harita Ankara nedir?`.

Selecting the primary action:

1. Marks the introduction as seen.
2. Enables the existing 1934 Kızılay aerial photo.
3. Uses the existing verified example camera.
4. Sets comparison position to 50%.
5. Opens swipe comparison.
6. Moves focus to the comparison handle when activated through the keyboard.

Retain non-modal behavior. The user can pan the map around the welcome surface.

### 6.11. Layer information

**File:** `LayerInfo.jsx`

Use the existing native `<dialog>` behavior.

#### Desktop

- Centered dialog.
- Width 420 px.
- Maximum width `W - 32`.
- Maximum height `min(640px, U - 48px)`.
- Padding 20 px.
- Radius 16 px.

#### Mobile

- Bottom-aligned native dialog.
- Same width and horizontal anchor as the sheet.
- Maximum height 75% of usable height.
- Radius 20 px on the upper corners.
- Padding 16 px plus bottom safe area.
- Internal content scrolling.
- Fixed title and close button.

Use a single shared information dialog mounted at map level, with the selected layer passed explicitly.

Both catalog and active-layer information buttons open the same dialog.

#### Information hierarchy

```text
1934 · Kızılay                       ×
Hava fotoğrafı

Yıl                         1934
Hazırlayan kurum            …
Ölçek                       …

Orijinal görüntüyü aç             ↗
Kaynak ayrıntıları                 ⌄

ⓘ Eski haritalarda küçük konum
  farkları olabilir.
```

Only show metadata that exists.

Retain `getLayerInfoRows()` and its tested metadata rules.

Move raw technical source identifiers into the collapsed `Kaynak ayrıntıları` disclosure. Do not present an unverified institution or attribution inferred from a tileset ID.

Show a short explanation first:

> Eski haritalar elle hizalandığı için günümüzle aralarında birkaç metre veya daha fazla fark olabilir.

Keep the existing `GEOREFERENCE_NOTE` available within the expanded details.

Use the information icon and muted text. Reserve danger and warning styling for actual errors and important coverage limitations.

When closing, restore focus to the invoking control, with the active-layer summary as a fallback.

### 6.12. Sharing

**Files:** `ShareButton.jsx`, `ShareButton.css`

- 44 × 44 px fixed toolbar control.
- 20 px Share2 icon.
- Surface 1.
- Radius 12 px.
- Tooltip `Paylaş`.
- Accessible name `Bu görünümün bağlantısını paylaş`.

Keep the same position while opening and closing other controls.

Retain the existing sharing service behavior:

- Native share sheet on supported touch devices.
- Clipboard fallback.
- Current URL serialization before sharing.
- No success toast when the user cancels the native share sheet.
- Loading guard against multiple activations.

Use the existing messages:

```text
Bağlantı kopyalandı
Bağlantı kopyalanamadı
```

### 6.13. Toasts and loading feedback

**File:** `MapToast.jsx`

| Property | Value |
|---|---|
| Maximum width | 420 px |
| Minimum height | 48 px |
| Padding | 8 px 12 px |
| Icon | 20 px |
| Close target | 44 × 44 px |
| Radius | 12 px |
| Background | Surface 3 |
| Default duration | 5 seconds |

Use a leading status icon and a short message. Remove the permanent yellow border.

Place a toast 8 px below the lowest visible top-row element, comparison label or labels notice.

When a search dropdown occupies that space, queue ordinary confirmations until the dropdown closes. Present relevant errors inside the active search or layer surface.

Do not cover the comparison handle or its drag area.

Pause timed dismissal while focused or hovered.

Retain `role="status"` for normal updates. Use `role="alert"` for actionable errors requiring immediate attention.

#### Loading and error states

| Situation | Display |
|---|---|
| Base map loading | Small centered `Harita yükleniyor…` indicator |
| Historical layer loading | Inline loader beside layer identity |
| Partial availability | `Görüntünün bir kısmı yüklenemedi.` |
| Network error | `Harita yüklenemedi. İnternet bağlantınızı kontrol edin.` |
| Missing source | `Bu harita şu an sunucuda bulunamadı.` |
| Retry | `Tekrar dene` |
| Missing bounds | `Bu katmanın kapsadığı alan bilinmiyor.` |
| Location permission | Existing `geolocationMessages.js` copy |

A failed historical source must leave the base map usable.

Expected missing tiles outside historical coverage must continue through the existing error-classification logic.

---

## 7. Mobile bottom sheet

This is the highest-priority redesign.

The sheet should behave like a predictable extension of the map. Users should be able to open it, choose a year and return to the map without understanding the mechanics of draggable panels.

### 7.1. Three states

```text
COLLAPSED
    │
    │  Tap Katmanlar / drag upward
    ▼
HALF
    │
    │  Choose a category / expand / drag upward
    ▼
FULL
    │
    │  Select a layer
    ▼
COLLAPSED WITH ACTIVE LAYER
```

All three states are reachable through buttons.

### 7.2. Snap heights

Use the visible viewport and actual safe-area values.

```js
const usableHeight = Math.max(
    0,
    viewportHeight - topInset - safeBottom
);

const collapsedContent = hasActiveLayer ? 152 : 64;

const collapsed =
    collapsedContent + safeBottom;

const half =
    Math.min(
        460,
        Math.max(196, Math.round(usableHeight * 0.45))
    ) + safeBottom;

const full =
    Math.min(
        800,
        Math.round(usableHeight * 0.80),
        usableHeight - 132
    ) + safeBottom;
```

Normalize the resulting heights before use.

- Clamp all heights to the available viewport.
- Keep snap positions at least 44 px apart.
- Drop the intermediate `half` position when space cannot accommodate three distinct stops.
- When the usable height falls below 360 px, use a 64 px compact active header with the opacity control available through expansion.
- For unusually short viewports, fit the expanded mode beneath the visible toolbar and credit targets.
- When text enlargement requires additional room, measure the required collapsed content height. Preserve that height and remove an intermediate snap if necessary.

The expanded header's measured size must never overwrite the collapsed header measurement.

#### Expected positions with zero insets

| Viewport | Idle | Active | Half | Full | Full top edge |
|---|---:|---:|---:|---:|---:|
| 320 × 568 | 64 | 152 | 256 | 436 | 132 |
| 375 × 667 | 64 | 152 | 300 | 534 | 133 |
| 390 × 844 | 64 | 152 | 380 | 675 | 169 |
| 430 × 932 | 64 | 152 | 419 | 746 | 186 |
| 768 × 1024 | 64 | 152 | 460 | 800 | 224 |

#### Example with device and preview insets

For a 390 × 844 viewport with a combined top inset of 87 px and a bottom safe area of 34 px:

```text
Usable height     723 px
Idle               98 px
Active            186 px
Half              359 px
Full              612 px
```

### 7.3. Collapsed state — no active layer

```text
┌────────────────────────────────────┐
│               ━━━━                 │
│ [▱ Katmanlar                ↑] [◷ Yıllar]│
└────────────────────────────────────┘
```

- Overall height 64 px + B.
- Horizontal padding 12 px.
- Visual grabber integrated into the upper edge.
- Main action row begins 12 px from the top.
- Action height 44 px.
- Bottom padding 8 px + B.
- `Katmanlar` fills remaining space.
- `Yıllar` is 104 px wide.
- Gap 8 px.

`Katmanlar` is the primary discovery action. The button uses subtle accent emphasis with the layers icon.

The empty-state sentence and disabled compare button are removed.

### 7.4. Collapsed state — active layer

```text
┌────────────────────────────────────┐
│               ━━━━                 │
│ 1934 · Kızılay              [i] [×]│
│ Görünürlük ━━━━━━━━━●──────    %70 │
│ [Katmanlar] [Karşılaştır] [Yıllar] │
└────────────────────────────────────┘
```

Exact vertical structure:

```text
12 px   Top inset and grabber
44 px   Layer identity and actions
44 px   Opacity row
44 px   Main actions
 8 px   Bottom padding
─────
152 px  Plus safe-area-inset-bottom
```

Horizontal geometry:

- Identity and slider rows use 12 px gutters.
- Action row uses 8 px gutters and 8 px gaps.
- Action grid is `1fr 112px 1fr`.
- Use 13 px button text where necessary.
- Keep all three targets at least 44 px high.

Display the active category in the title when it clarifies a bare year.

If multiple layers are open, add an accessible `+2` count beside the title. Tapping the identity opens the full active-layer list.

When comparing, use `compare.leftLayerId` as the compact sheet identity. The selected comparison layer can differ from the ordinary top layer.

A failed layer replaces the slider row with a short error and `Tekrar dene`. Expand the sheet only if the error cannot fit at the user's text size.

### 7.5. Half-open state

Purpose: Choose a collection or immediately open a representative image.

Header height 64 px.

```text
                ━━━━
Katmanlar                     [↑] [↓]
```

Body order:

1. `Haritalar`
2. `Planlar`
3. `Hava fotoğrafları`
4. `Hızlı seçim`, when space permits

All category rows are visible at the half position.

Use 52 px category targets. Reduce them to 44 px only on short screens where necessary.

A category tap expands directly to full height with that category open.

The quick choices use existing verified catalog entries, in this order:

1. `1934 · Kızılay` — Hava fotoğrafı
2. `1940 · Harita`
3. `1937 · Jansen 1/2k` — Plan

Render only complete 48 px quick-choice rows that fit the available body.

For half heights of 300 px and below, omit the quick-choice heading. If no complete row fits, show only category actions and a compact `Tümünü göster` action where space permits.

When layers are already open, replace quick choices with compact active-layer summaries.

The half state has no independent vertical content scrolling.

Remove the following from the half state:

- Duplicate `Katmanlar` button.
- Sharing button.
- Empty active-layers message.
- Opacity controls.
- Four-way mode selector.
- Advanced settings.
- General help paragraph.

### 7.6. Full state

The full sheet supports catalog browsing, active-layer management and advanced settings.

Structure:

```text
Fixed header — 64 px
────────────────────
Açık katmanlar, when present
Haritalar
Planlar
Hava fotoğrafları
Görünüm, when a layer is open
Gelişmiş seçenekler
────────────────────
Bottom safe area
```

The header supplies:

- Drag handle.
- `Katmanlar` title.
- Collapse-to-half button.
- Close-to-collapsed button.

The body is the only vertical scrolling region.

Open the requested category automatically. For a general full-sheet expansion with no existing choice, open `Haritalar`.

Retain accordion keyboard behavior.

Selecting a layer:

1. Enables the layer through the existing method.
2. Returns the sheet to the collapsed state.
3. Calculates the new compact active height.
4. Applies map padding using the settled geometry.
5. Performs any appropriate existing zoom-to-layer operation.
6. Announces loading and availability.

The camera must use the final collapsed layout before calculating the target viewport.

### 7.7. Grabber design and hit area

| Property | Value |
|---|---|
| Visible width | 36 px |
| Visible height | 4 px |
| Border radius | 999 px |
| Top offset | 8 px |
| Default color | `rgba(255,255,255,.50)` |
| Held color | `--accent` |
| Minimum interactive area | 72 × 44 px |
| Cursor | `grab`, then `grabbing` |

Keep the entire non-interactive header area draggable.

Integrate the grabber button into the heading or layer-identity region. This allows its hit area to extend into the header without adding a separate 44 px strip or overlapping adjacent controls.

Reserve independent hit rectangles for information, close, expand, collapse and timeline controls.

The bar is a visual affordance. It should never be the only way to operate the sheet.

### 7.8. Gesture ownership

| Gesture start | Owner |
|---|---|
| Grabber | Sheet |
| Empty header area | Sheet |
| Collapsed identity area | Sheet after threshold |
| Opacity input | Native range |
| Close, information or action button | Button |
| Half-state body, upward gesture | Sheet expansion |
| Half-state body, downward gesture | Sheet collapse |
| Full-state body with `scrollTop > 0` | Content scroll |
| Full-state body at top, upward movement | Content scroll |
| Full-state body at top, downward movement | Sheet collapse |
| Timeline years | Horizontal timeline scroll |
| Comparison handle | Comparison |
| Map canvas | MapLibre |

A gesture has exactly one owner after direction lock.

### 7.9. Gesture physics

Use Pointer Events and animation-frame-based transform updates.

#### Thresholds

| Parameter | Value |
|---|---:|
| Tap movement tolerance | 6 px |
| Vertical direction-lock ratio | 1.20 |
| Velocity sampling window | 80 ms |
| Minimum fling velocity | 0.55 px/ms |
| Fast fling velocity | 1.25 px/ms |
| Projection time | 160 ms |
| Maximum visual overdrag | 20 px |
| Normal settlement | 240 ms |
| Long settlement | 300 ms |
| Fling settlement | 180 ms |

Positive `velocityY` means downward movement.

Calculate velocity from recent samples, rather than only the last two events.

```js
const velocityY =
    (latest.y - oldest.y) /
    Math.max(1, latest.time - oldest.time);
```

Discard samples older than 80 ms. Treat a stationary release after 80 ms as zero velocity.

#### Drag position

```js
const rawHeight = startHeight - deltaY;
```

Inside the snap range, follow the finger directly.

Outside the range, apply resistance:

```js
function rubberBand(distance) {
    const sign = Math.sign(distance);
    const magnitude = Math.abs(distance);

    return sign * 20 * (1 - Math.exp(-magnitude / 60));
}

function resistedHeight(value, min, max) {
    if (value < min) {
        return min + rubberBand(value - min);
    }

    if (value > max) {
        return max + rubberBand(value - max);
    }

    return value;
}
```

Provide a continuous background beneath the sheet during overdrag. Never expose a gap at the bottom.

#### Release behavior

```js
const projectedHeight = clamp(
    currentHeight - velocityY * 160,
    minHeight,
    maxHeight
);
```

- Below 0.55 px/ms, select the nearest projected snap.
- At or above 0.55 px/ms, advance at least one snap in the fling direction.
- At or above 1.25 px/ms, permit skipping the middle snap when the projected height passes its midpoint toward the extreme.
- At exactly equal distances, retain the previous snap.
- A canceled gesture returns to its last committed snap.

Use the existing `resolveSheetSnap()` helper as the implementation location.

There should be no bounce after settlement.

### 7.10. Scroll-versus-drag implementation

The current body uses `touch-action: pan-y` while also attempting to capture a downward pointer gesture. Browsers can take ownership of that gesture before the component has enough information to choose the sheet.

Choose a deterministic policy before each gesture begins.

```css
.mobileSheet {
    position: absolute;
    bottom: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    overscroll-behavior: none;
    border-radius: 20px 20px 0 0;
}

.mobileSheetHeader {
    flex: none;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
}

.mobileSheetGrabber {
    touch-action: none;
    cursor: grab;
}

.mobileSheetBody {
    flex: 1 1 auto;
    min-height: 0;
    overscroll-behavior-y: contain;
    overflow-x: hidden;
    scrollbar-gutter: stable;
}

.mobileSheet-collapsed .mobileSheetBody {
    display: none;
}

.mobileSheet-half .mobileSheetBody {
    overflow-y: hidden;
    touch-action: pan-x pinch-zoom;
}

.mobileSheet-full .mobileSheetBody {
    overflow-y: auto;
    touch-action: pan-y pinch-zoom;
    -webkit-overflow-scrolling: touch;
}

.mobileSheet-full .mobileSheetBody[data-at-top="true"] {
    touch-action: pan-x pinch-zoom;
}

.mobileSheet.isDragging {
    transition: none;
    user-select: none;
}

.mobileSheet button,
.mobileSheet a {
    touch-action: manipulation;
}

.mobileSheet input[type="range"] {
    touch-action: pan-y;
}
```

Implementation rules:

1. Maintain `data-at-top` from the body's scroll event using a 1 px tolerance.
2. With positive `scrollTop`, allow native vertical scrolling and momentum.
3. At the top, begin with a pending pointer gesture.
4. If movement is downward and clearly vertical, capture the pointer and drag the sheet.
5. If movement is upward at full height, manually advance `scrollTop` for that pointer sequence, because the browser's initial gesture policy reserved vertical movement for the component.
6. Apply decaying momentum for that manual upward sequence, using an initial velocity capped at 2 px/ms and deceleration of 0.003 px/ms².
7. On the next gesture, native scrolling resumes when the list is away from its upper boundary.
8. Stop native or manual scrolling at the top of the list. Require a fresh downward gesture to collapse the sheet.
9. Never transfer an opacity or comparison gesture to the sheet.

Do not change `touch-action` halfway through an active pointer sequence and expect the browser to reconsider its initial gesture ownership.

### 7.11. Pointer Events implementation notes

Retain the class-component architecture and existing method boundaries where practical.

```text
pointerdown
    Record pointer ID, start point, actual visible height and time.

pointermove
    Establish axis after 6 px.
    Decide owner.
    Capture pointer if the sheet owns the gesture.
    Update pending height.
    Schedule one animation frame.

animation frame
    Apply the latest transform.
    Publish temporary visible height for floating UI geometry.

pointerup
    Calculate velocity.
    Resolve target snap.
    Release pointer capture.
    Animate to the target.
    Commit sheet state and final height.

pointercancel / lostpointercapture
    Clear gesture state.
    Return to committed position.
    Restore all interaction flags.
```

Additional requirements:

- Ignore secondary pointers and non-primary mouse buttons.
- Suppress the click generated by a genuine drag.
- Clear suppression immediately after the associated pointer sequence.
- Copy coordinates and timestamps synchronously from React 16 synthetic events.
- Avoid `setState()` on every pointer movement.
- Cancel outstanding animation frames during unmount and resize.
- Allow a second drag to interrupt a running settlement animation from its current visual position.

### 7.12. Sheet geometry and blank-area prevention

The current captures show an unacceptable discrepancy between the compact controls and the actual occupied viewport.

Use two separate measurements:

```text
committedHeight
    The final occupied height of the resting sheet.

dragHeight
    The temporary visible height while dragging or settling.
```

At rest, the sheet's actual CSS height must equal its committed occupied height.

```js
sheet.style.height = `${committedHeight}px`;
sheet.style.transform = 'none';
```

During a gesture, a temporarily expanded sheet can be translated within a fixed, clipped dock wrapper.

```js
sheet.style.height = `${fullHeight}px`;

sheet.style.transform =
    `translate3d(0, ${fullHeight - dragHeight}px, 0)`;
```

After settlement:

1. Commit the final CSS height.
2. Clear the transform.
3. Remove hidden content from the sequential focus order.
4. Restore the correct body scroll mode.
5. Publish the exact occupied height.

Ensure the temporary full-height element never creates document overflow.

Use `ResizeObserver` for required content measurements, with a guarded fallback for browsers without support.

Measure the compact header independently from expanded content.

The following invariant is mandatory:

```js
Math.abs(
    sheet.getBoundingClientRect().height -
    computedLayout.sheetHeight
) <= 1
```

Apply this at rest.

Additional invariant:

```js
Math.abs(
    sheet.getBoundingClientRect().bottom -
    visualViewportBottom
) <= 1
```

### 7.13. Map behavior while dragging

- Keep the map visible and stationary during sheet dragging.
- Move the credits with the visible sheet edge.
- Hide the timeline before starting a sheet expansion.
- Collapse or hide the control rail as available height changes.
- Suppress obstructed comparison controls during expanded catalog browsing.
- Do not call `map.resize()` on every drag frame.
- Do not change map padding on every pointer event.

At settlement, synchronize map padding once through `setMapPadding()`.

Preserve `sheetMapPadding()`'s upper safety cap of 50% of viewport height while the catalog is expanded.

Apply the full compact occupied height when the sheet returns to its collapsed position.

Ensure the comparison overlay receives identical padding through `syncOverlayCamera()`.

### 7.14. Keyboard and screen reader behavior

Keep `.mobileSheetGrabber` as a native button.

```jsx
<button
    type="button"
    className="mobileSheetGrabber"
    aria-expanded={sheetState !== 'collapsed'}
    aria-controls="mobileSheetBody"
    aria-label={grabberLabel}
>
    <span
        className="mobileSheetGrabberBar"
        aria-hidden="true"
    />
</button>
```

| Action | Keyboard |
|---|---|
| Expand one position | ArrowUp |
| Collapse one position | ArrowDown |
| Fully expand | End |
| Collapse completely | Home |
| Activate grabber | Enter or Space |
| Dismiss expanded sheet | Escape |

Accessible action labels:

```text
Katmanları aç
Katman panelini genişlet
Katman panelini küçült
Katman panelini kapat
```

Announce settled states through a polite live region:

```text
Katmanlar açıldı.
Katmanlar tam ekran açıldı.
Katman paneli küçültüldü.
```

Do not announce intermediate pixel changes.

At the half position, expose only fully visible body content to keyboard navigation.

Use `focus({preventScroll: true})` when returning focus to the compact header.

---

## 8. Bottom timeline

### 8.1. Product decision

The timeline is a historical browsing tool. Its visual emphasis belongs on dates and the changing map.

Remove the current collection of category pills, wrapped navigation rows, boxed date buttons, explanatory footer and separate close pill.

Use a single compact surface with two predictable rows.

### 8.2. Mobile timeline

```text
┌─────────────────────────────────────────┐
│ [☷] [1934 · Kızılay ⌄] [Karşılaştır] [×]│
│ [‹]  …1932   [● 1934 ²]   1936…     [›] │
└─────────────────────────────────────────┘
```

Exact geometry:

```text
 8 px   Top padding
44 px   Context and actions
 8 px   Gap
44 px   Year navigation
 8 px   Bottom padding
─────
112 px  Plus safe-area-inset-bottom
```

The mobile timeline replaces the compact bottom sheet.

It uses the same horizontal position, width, surface, shadow and upper corner treatment.

It does not have a drag handle. Its primary gesture is horizontal browsing.

The close button returns to the previous compact sheet state.

### 8.3. Desktop timeline

```text
┌────────────────────────────────────────────────────────────────┐
│ [☷ Tümü]     1934 · Kızılay · Hava fotoğrafı ⌄       [×]      │
│ [‹]  1929   ~1930   1932   [● 1934 ²]    1936   1937    [›]   │
└────────────────────────────────────────────────────────────────┘
```

- Maximum width 760 px.
- Height 112 px.
- Radius 16 px.
- Horizontal padding 8 px.
- Surface 2.
- Bottom gap 84 px on ordinary desktop heights.
- Close button inside the surface.

When the layer panel is open, center the timeline in the available map area, constrained by the panel's right edge and the control rail.

Calculate:

```js
const leftLimit = Math.max(
    safeLeft + 12,
    panelOpen ? panelRight + 12 : 0,
    previewReserved ? 232 : 0
);

const rightLimit = controlsLeft - 12;

const timelineWidth = Math.min(
    760,
    rightLimit - leftLimit
);

const timelineLeft = clamp(
    (viewportWidth - timelineWidth) / 2,
    leftLimit,
    rightLimit - timelineWidth
);
```

### 8.4. Opening and closing

#### Mobile

The collapsed sheet contains a `Yıllar` button with a history icon.

Opening the timeline:

1. Stores the active-layer context.
2. Closes any expanded sheet.
3. Replaces the collapsed sheet with the timeline.
4. Preserves camera and comparison position.
5. Centers the current year.

#### Desktop

The idle map uses a `Yıllar` trigger at the bottom.

Opening replaces the trigger with the timeline at the same bottom anchor.

Do not display the old `Çizelgeyi kapat` pill below the open timeline.

### 8.5. Year chips

| Property | Standard | Active |
|---|---|---|
| Height | 44 px | 44 px |
| Minimum width | 68 px | 68 px |
| Multiple-image width | 88 px | 88 px |
| Horizontal padding | 12 px | 12 px |
| Radius | 8 px | 8 px |
| Type | 14/20, 600 | 14/20, 700 |
| Background | Transparent | Solid accent |
| Text | Secondary | Dark accent text |
| Category dot | 6 px | 6 px with dark outline |

Use 4 px horizontal gaps.

A single continuous surface contains the year chips. Avoid permanent borders around every year.

#### Examples

```text
● 1924 ²
● ~1928 ⁵
● 1934 ²
● 1940
● 1967
Bugün
```

The small count indicates multiple available images.

Use a readable 12 px count inside a subtle 16 px-high count lozenge. The superscript treatment above is illustrative.

For approximate dates, retain the existing `~` marker.

Use `formatYearLabel()` for visual labels.

Screen reader examples:

```text
1924, 2 görüntü
Yaklaşık 1928, 5 görüntü
1934, 2 görüntü, seçili
1940, harita
Bugün, uydu görüntüsü
```

When a year contains multiple categories, render up to three adjacent 6 px category dots, or the selected candidate's category dot when active. Preserve the count.

Expose category names through the chooser and accessible label.

### 8.6. Category filtering

Replace four permanently visible mobile filter buttons with one filter control.

```text
[☷]
```

Desktop can show the selected category beside the icon.

Opening the filter presents:

```text
Görüntü türü

✓ Tümü
  Haritalar
  Planlar
  Hava fotoğrafları
```

- 44 px minimum row height.
- 224 px width on desktop.
- Anchored above the timeline when space is available.
- On small screens, use a bounded selection dialog.
- Close on selection, Escape or outside activation.

Retain `activeCategory` and `candidatesFor()`.

The count displayed for a year must reflect the current filter.

If the selected year has no candidate under the new category, preserve the current map until the user chooses another available year. Clearly remove the selected chip indication from the filtered list.

### 8.7. Multiple images for one year

A year tap picks the currently selected candidate if available, then falls back to `pickLayerForYear()`.

The upper context row displays the selected image name and a chevron when alternatives exist.

```text
1934 · Kızılay  2/2  ⌄
```

Tapping the title opens a chooser:

```text
1934 yılına ait görüntüler

  Ankara haritası
✓ Kızılay · Hava fotoğrafı
```

Each option has a minimum height of 48 px.

Group title, year information and candidate visibility remain accessible without requiring a second horizontal scroller.

Support the five-image 1928 group and the multiple 1939 aerial photos without wrapping the timeline itself.

### 8.8. Horizontal scrolling

Use browser-native horizontal scrolling and CSS scroll snapping.

```css
.timelineYearViewport {
    position: relative;
    min-width: 0;
    overflow: hidden;
}

.timelineYears {
    display: flex;
    flex-wrap: nowrap;
    align-items: center;
    gap: 4px;
    width: 100%;
    min-width: 0;
    min-height: 44px;
    margin: 0;
    padding: 0;
    overflow-x: auto;
    overflow-y: hidden;
    overscroll-behavior-x: contain;
    scroll-snap-type: x proximity;
    scroll-padding-inline: 8px;
    -webkit-overflow-scrolling: touch;
    touch-action: pan-x pinch-zoom;
}

.timelineYear {
    display: inline-flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: 68px;
    height: 44px;
    padding: 0 12px;
    border: 0;
    border-radius: 8px;
    color: var(--text-secondary);
    background: transparent;
    font-size: 14px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    scroll-snap-align: center;
    scroll-snap-stop: normal;
    cursor: pointer;
}

.timelineYear.isActive {
    color: var(--text-on-accent);
    background: var(--accent);
    font-weight: 700;
}

.timelineYear:focus-visible {
    outline: 2px solid var(--focus-ring-color);
    outline-offset: -3px;
    box-shadow: inset 0 0 0 5px var(--focus-halo);
}

@media (hover: hover) {
    .timelineYear:not(.isActive):hover {
        background: var(--surface-raised-hover);
        color: var(--text-primary);
    }
}

@media (pointer: coarse) {
    .timelineYears {
        scrollbar-width: none;
    }

    .timelineYears::-webkit-scrollbar {
        display: none;
    }
}
```

Keep native momentum on touch hardware.

A horizontal scroll browses dates. **It must never activate a historical source automatically.** Activation occurs through a tap, click or keyboard command.

This prevents unwanted map changes and unnecessary tile requests during exploratory scrolling.

### 8.9. Edge fading

Create an 18 px fade at each scrollable edge.

Use pseudo-elements on `.timelineYearViewport` with `pointer-events: none`.

```css
.timelineYearViewport::before,
.timelineYearViewport::after {
    position: absolute;
    top: 0;
    bottom: 0;
    z-index: 1;
    width: 18px;
    content: "";
    opacity: 0;
    pointer-events: none;
}

.timelineYearViewport::before {
    left: 0;
    background: linear-gradient(
        to right,
        #1d1f21,
        rgba(29, 31, 33, 0)
    );
}

.timelineYearViewport::after {
    right: 0;
    background: linear-gradient(
        to left,
        #1d1f21,
        rgba(29, 31, 33, 0)
    );
}

.timelineYearViewport.canScrollLeft::before,
.timelineYearViewport.canScrollRight::after {
    opacity: 1;
}
```

Update flags on scroll, size changes and category changes.

```js
const canScrollLeft = element.scrollLeft > 2;

const canScrollRight =
    element.scrollWidth -
    element.clientWidth -
    element.scrollLeft > 2;
```

The previous and next buttons remain visible on both sides of the year viewport. Each has a 44 × 44 px target.

Hide the corresponding fade when the first or last item is reached.

### 8.10. Centering the selected year

Center on:

- Timeline opening.
- Explicit year selection.
- Previous or next year activation.
- Category changes that keep a valid selected year.
- Viewport changes.
- Restoring a shared link.

Use refs keyed by year.

```js
centerActiveYear = (smooth = true) => {
    const rail = this.yearsRef;
    const chip = this.yearRefs[this.activeYearKey()];

    if (!rail || !chip) return;

    const railRect = rail.getBoundingClientRect();
    const chipRect = chip.getBoundingClientRect();

    const target =
        rail.scrollLeft +
        chipRect.left -
        railRect.left -
        (rail.clientWidth - chipRect.width) / 2;

    const max = rail.scrollWidth - rail.clientWidth;

    rail.scrollTo({
        left: Math.max(0, Math.min(target, max)),
        behavior: smooth && !this.reducedMotion
            ? 'smooth'
            : 'auto'
    });
};
```

Use dynamic start and end spacer elements equal to half the visible rail width minus half the corresponding edge chip width. This permits centering the first and last choices.

Schedule centering after layout using `requestAnimationFrame`.

Do not repeatedly center during free scrolling.

Do not call page-level `scrollIntoView()` on a chip.

### 8.11. Previous and next navigation

Retain `adjacentYearKey()` for the chronological catalog years.

The navigation buttons select the previous or next available year.

- Left arrow: `Önceki yıl`.
- Right arrow: `Sonraki yıl`.
- At the first year, disable previous.
- After the last historical year, the next control selects `Bugün`.
- From `Bugün`, previous selects the latest historical year.

Support keyboard navigation:

| Key | Action |
|---|---|
| Left / Right | Move focused year |
| Enter / Space | Activate focused year |
| Home | First filtered year |
| End | Bugün |
| Escape | Close timeline |

Use roving `tabIndex` for the year buttons. Keep the existing button and `aria-pressed` semantics.

### 8.12. Playback

**Do not implement automatic playback in this redesign.**

The historical sources cover different areas and include multiple images for some years. Automatic progression would need additional loading, coverage and cancellation behavior.

Previous and next year controls provide deliberate comparison while keeping the interface compact.

### 8.13. Map behavior during year changes

Retain `Timeline.jsx`'s existing selection guard and deferred comparison updates.

Every year change must preserve:

- Map center.
- Zoom.
- Bearing.
- Pitch.
- Comparison position.
- Existing independently enabled layers.

Use:

```js
onEnableLayer(layer.id, { zoom: false });
```

Track which layer was opened exclusively by timeline navigation. Remove only that layer on the next timeline selection.

Do not disable a layer that was already open independently before the user selected it through the timeline.

For swipe comparison, the selected candidate becomes the historical left image.

Keep the right side as current satellite imagery.

### 8.14. Timeline notices

Coverage feedback should appear in the context row or a bounded contextual notice above the timeline.

| Condition | Display |
|---|---|
| Outside coverage | `Bu yıl için bulunduğunuz bölgede görüntü bulunmuyor.` |
| Coverage action | `Haritanın kapsadığı alana git` |
| Unknown coverage | `Bu konumdaki kapsam bilinmiyor.` |
| Plan selected | `İmar planı · Önerilen düzenleme` |
| Loading | `Görüntü yükleniyor…` |
| Failed | `Görüntü yüklenemedi.` with retry |

Preserve full plan explanations in the selection details.

Do not automatically move the camera to another region when coverage is unavailable.

### 8.15. Short landscape layout

When usable height is below 340 px, collapse the timeline into a single 56 px-high surface.

```text
[☷] [‹]  1929  ~1930  [1934]  1936  [›] [×]
```

Keep the selected candidate chooser accessible through the active chip.

In comparison, preserve an independently visible `Bitir` action.

---

## 9. Swipe comparison

### 9.1. Comparison entry

Comparison is the app's signature feature.

Entering it must:

1. Close the desktop panel.
2. Collapse the mobile sheet.
3. Dismiss the welcome surface.
4. Preserve camera position.
5. Use the requested historical layer.
6. Begin at 50% for a new comparison.
7. Preserve a restored position from a shared link.
8. Preserve the currently open timeline if comparison was started there.

Retain the existing MapLibre architecture:

- One interactive primary map.
- One transparent historical overlay map.
- One historical source on the overlay at a time.
- CSS clipping.
- Synchronized center, zoom, bearing, pitch and padding.

### 9.2. Divider

| Property | Value |
|---|---|
| Line width | 2 px |
| Line color | `rgba(255,250,240,.96)` |
| Line halo | 1 px `rgba(0,0,0,.60)` |
| Visible handle | 44 × 44 px |
| Interactive handle | 56 × 56 px |
| Handle background | Surface 3 |
| Handle border | 2 px warm white |
| Chevron icon | 24 px |
| Held appearance | Accent border and larger 48 px visible disc |
| Cursor | `ew-resize` |

The circular handle should read as a physical object the user can grab.

Do not add glow, pulsing or idle animations.

```css
.compareHandle {
    position: absolute;
    display: grid;
    place-items: center;
    width: 56px;
    height: 56px;
    transform: translate(-50%, -50%);
    border: 0;
    background: transparent;
    cursor: ew-resize;
    pointer-events: auto;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
}

.compareHandleDisc {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    color: var(--text-primary);
    background: var(--surface-3);
    border: 2px solid #faf7f0;
    border-radius: 50%;
    box-shadow: var(--shadow-handle);
}

.mapComparison.isDragging .compareHandleDisc {
    width: 48px;
    height: 48px;
    border-color: var(--accent);
}
```

### 9.3. Vertical placement

The current handle can become inaccessible when the viewport or occupied sheet area changes.

Calculate its position from the actual unobstructed map area.

```js
const handleTop =
    Math.max(
        topRowBottom,
        comparisonLabelsBottom,
        labelsNoticeBottom || 0
    ) + 8;

const handleBottom = sheetMode
    ? bottomEdge - 56
    : bottomControlTop - 8;

const handleCenterY =
    Math.round((handleTop + handleBottom) / 2);
```

Reserve a minimum of 56 px between the bounds.

When insufficient space remains, first collapse map controls and move optional notices into menus.

For extremely short landscape heights, suppress the floating comparison labels and include the historical identity and `Bugün` in the comparison context surface.

#### Expected handle centers

Assumptions: zero safe-area insets, default text size, no labels notice, 50% divider.

| Viewport | Active comparison | Comparison with timeline |
|---|---:|---:|
| 375 × 667 | `(187.5, 278)` | `(187.5, 298)` |
| 390 × 844 | `(195, 366)` | `(195, 386)` |
| 768 × 1024 | `(384, 456)` | `(384, 476)` |
| 1440 × 900 | `(720, 432)` | `(720, 398)` |

The handle's vertical position stays unchanged during horizontal dragging.

### 9.4. Horizontal reach

The divider must support the complete 0–100% range.

Keep the clipping line at its true percentage.

Constrain the visual handle center so the 56 px hit rectangle remains reachable:

```js
const dividerX = width * position / 100;

const handleX = clamp(
    dividerX,
    safeLeft + 28,
    width - safeRight - 28
);
```

At the extreme positions, connect the handle visually to the real divider using a short horizontal line.

Preserve the original pointer-to-divider offset at drag start. This avoids jumping when the user grabs the handle away from its center.

Allow the user to drag all the way to either edge without losing the handle.

### 9.5. Drag behavior

- Start after 3 px of movement.
- Use pointer capture.
- Track only the active primary pointer.
- Stop event propagation to the map.
- Follow the pointer without easing.
- Update the clipping percentage and handle position together in one animation frame.
- Commit the shared comparison position on release.
- Do not animate the divider after release.
- Do not apply velocity or momentum.

The map remains fully pannable and zoomable outside the handle hit area.

Do not turn the entire vertical line into a wide invisible drag target. That would unnecessarily interfere with map interaction.

### 9.6. Comparison labels

Use:

```text
Geçmiş · 1940                     Bugün
```

For the example comparison:

```text
Geçmiş · 1934 Kızılay             Bugün
```

Keep labels 28 px high with:

- 12 px semibold text.
- 10 px horizontal padding.
- Surface 3.
- 8 px corner radius.
- No interaction.
- Historical accent indicator on the left.
- Neutral light indicator on the right.

The left label starts at `L + 12`.

The right label ends 12 px before the control column, or `R + 12` when no column is present.

Both begin 8 px below the top row.

At 390 px:

```text
Top row             y = 8–52
Comparison labels   y = 60–88
Handle safe region  begins at y = 96
```

Calculate available width separately for both sides.

```js
const leftAvailable =
    dividerX - 8 - labelLeftEdge;

const rightAvailable =
    labelRightEdge - dividerX - 8;
```

When a side becomes narrow:

1. Shorten `Geçmiş · 1934 Kızılay` to `1934 Kızılay`.
2. Shorten to `1934`.
3. Hide the label if even the short version cannot fit.

Keep the current `labelVisibility()` 15% threshold as an additional guard.

The accessible comparison description must always identify both sides.

For the comparison UI use `Bugün`. Keep the existing exported `TODAY_LABEL` compatibility in `comparisonService.js` where required by existing tests, and source the new visible wording from a dedicated presentation constant.

### 9.7. Comparison exit

Mobile:

```text
[Katmanlar] [Bitir] [Yıllar]
```

The middle button has the accessible name `Karşılaştırmayı kapat`.

Desktop:

```text
[× Karşılaştırmayı kapat]
```

Exiting restores the previous view mode and historical visibility through the existing `exitComparison()` behavior.

### 9.8. Coexistence with other surfaces

| User action | Result |
|---|---|
| Open timeline | Comparison remains active and handle recenters vertically |
| Change year | Historical image changes and the divider position is preserved |
| Adjust opacity | Historical overlay opacity updates |
| Open layer catalog | Temporarily hide divider controls while browsing and preserve comparison state |
| Choose another layer | Collapse catalog and resume comparison with selected layer |
| Cancel catalog | Resume previous comparison |
| Search | Hide displaced comparison labels while results occupy their area |
| Open layer information | Native dialog takes focus and comparison remains preserved underneath |
| Close last historical layer | Exit comparison |
| Rotate device | Recalculate handle and label rectangles |

While the catalog temporarily obscures comparison interaction, provide a visible `Karşılaştırmaya dön` action and a `Bitir` action.

### 9.9. Accessibility

Keep the existing `.compareHandle` semantics:

```jsx
role="slider"
aria-orientation="horizontal"
aria-valuemin={0}
aria-valuemax={100}
aria-valuenow={Math.round(position)}
```

Use:

```text
Karşılaştırma çizgisi
Geçmiş yüzde 40, bugün yüzde 60
```

Preserve current keyboard steps.

| Key | Effect |
|---|---|
| ArrowLeft | −2% |
| ArrowRight | +2% |
| Shift + Arrow | ±10% |
| PageUp | +10% |
| PageDown | −10% |
| Home | 0% |
| End | 100% |
| Escape while focused | Exit comparison |

Add a discoverable non-drag alternative through a `Karşılaştırma ayarları` menu with 44 px controls:

```text
Geçmişi genişlet
Ortala
Bugünü genişlet
```

The outer controls change the divider by 10 percentage points.

---

## 10. State coordination

### 10.1. Bottom surface ownership

Use one explicit calculation in `Map.jsx`.

```js
function resolveBottomSurface({
    sheetMode,
    welcomeOpen,
    timelineOpen,
    sheetState,
    hasActiveLayer,
    compareActive
}) {
    if (welcomeOpen && !compareActive) {
        return 'welcome';
    }

    if (sheetMode && sheetState !== 'collapsed') {
        return 'catalog';
    }

    if (timelineOpen) {
        return 'timeline';
    }

    if (sheetMode) {
        return hasActiveLayer
            ? 'active-sheet'
            : 'idle-sheet';
    }

    return 'desktop';
}
```

For the desktop state, render an active summary when the panel is closed and a historical layer is active. During comparison, render only the timeline entry at the bottom.

There must never be two independently positioned mobile bottom surfaces.

### 10.2. State transition matrix

| Starting state | Action | Result |
|---|---|---|
| Welcome | Haritaya başla | Idle map |
| Welcome | 1934 Kızılay'ı keşfet | Example comparison |
| Idle | Katmanlar | Half sheet or open panel |
| Half sheet | Category | Full sheet with selected category |
| Full sheet | Layer selection | Compact active sheet |
| Active sheet | Karşılaştır | Comparison |
| Active sheet | Yıllar | Timeline |
| Timeline | Year selection | Timeline remains open |
| Timeline | Close | Previous compact state |
| Comparison | Yıllar | Comparison and timeline |
| Comparison | Bitir | Previous viewing mode |
| Any layer state | Information | Native layer dialog |
| Any state | Search | Search results with conflicting popovers dismissed |

Preserve the existing independent map state:

```text
openLayers
opacity
layerStatuses
viewMode
compare
activeYear
activeCategory
labelsVisible
```

The redesign changes presentation and coordination. Historical layer IDs, tilesets and shared URL formats remain intact.

### 10.3. Escape priority

Extend `src/utils/escapePriority.js` while retaining the existing priority relationships.

1. Native dialog.
2. Map tools menu or settings popover.
3. Search result list.
4. Welcome surface.
5. Timeline candidate or category chooser.
6. Timeline.
7. Comparison when the divider has focus.
8. Expanded mobile sheet.
9. Desktop panel.

One Escape press closes exactly one interface level.

### 10.4. Focus management

- Opening a dialog moves focus into the dialog.
- Closing a dialog restores the invoking control.
- Opening a menu moves focus to the first actionable item.
- Closing a menu restores its trigger.
- Opening a catalog through keyboard interaction focuses the requested category.
- Selecting a layer returns focus to the compact summary or active-layer heading.
- Hidden controls cannot receive focus.
- Offscreen sheet controls cannot initiate browser scrolling.
- Pointer-driven map interaction should not cause unexpected focus changes.

Use `preventScroll: true` where supported.

Avoid focus traps on non-modal floating surfaces.

---

## 11. Motion specification

Motion should explain a change of state and stop immediately when the user takes control.

| Interaction | Duration | Easing |
|---|---:|---|
| Button press | 80 ms | Ease out |
| Hover/background change | 120 ms | Ease out |
| Tooltip appearance | 120 ms | Ease out |
| Search results opening | 120 ms | Ease out |
| Desktop panel opening | 180 ms | Ease out |
| Desktop panel closing | 160 ms | Standard |
| Timeline opening | 180 ms | Ease out |
| Timeline closing | 120 ms | Standard |
| Normal sheet settlement | 240 ms | Sheet curve |
| Long sheet settlement | 300 ms | Sheet curve |
| Fast sheet fling | 180 ms | Sheet curve |
| Comparison dragging | 0 ms | Direct manipulation |
| Opacity movement | 0 ms | Direct manipulation |
| Dialog opening | 160 ms | Ease out |
| Toast entrance | 160 ms | Ease out |
| Toast exit | 120 ms | Standard |

Maximum decorative displacement is 8 px.

The sheet travels its actual snap distance. The desktop panel travels horizontally from its own edge.

Avoid:

- Bouncing sheets.
- Automatic pulsing indicators.
- Decorative map zooms.
- Animated count badges.
- Cascading list animations.
- Repeated animations while tiles load.
- Transitions between individual pointer moves.

### 11.1. Reduced motion

When `prefers-reduced-motion: reduce` is active:

- Disable CSS transitions and animations.
- Set JavaScript settlement durations to zero.
- Use immediate timeline centering.
- Disable overdrag elasticity.
- Stop manual momentum after release.
- Retain direct pointer manipulation.
- Use a static loading indicator and text.
- Use immediate map camera movement for application-triggered flights and resets.

Update `mapController.js`, `MapControls.js` and sheet animation logic to share a reduced-motion helper.

Mapbox/MapLibre camera changes triggered through JavaScript require explicit handling in addition to the CSS media query.

---

## 12. Implementation plan

Implement in the following order.

### Step 1 — Establish regression coverage

**Files**

```text
src/utils/viewport.test.js
src/utils/layoutRects.test.js
src/utils/escapePriority.test.js
src/components/Map/Map.test.js
src/components/Map/Timeline.test.js
src/components/Map/MapComparison.test.js
```

Add failing tests for the proposed behavior before modifying geometry.

Cover:

- Collapsed, half and full sheet heights.
- Device safe areas.
- Preview exclusion at widths of 900–1023 px.
- Mobile timeline replacing the sheet.
- Comparison handle hit rectangles at 0%, 50% and 100%.
- Desktop initial closed state.
- Adaptive control groups.
- Hidden component focus behavior.
- Same-year candidate selection.
- Timeline layer ownership.

Existing tests explicitly encode the old 45%/88% geometry, 32 px desktop controls, floating timeline pill and share placement. Update those specific expectations alongside the intentional design changes.

Preserve the behavioral tests for URL state, loading, comparison, filtering, opacity and layer management.

### Step 2 — Install the visual foundation

**Files**

```text
mapui/index.html
src/index.jsx
src/index.css
src/styles/tokens.css
src/components/Map/Map.css
src/components/About/About.css
```

- Install the proposed token block.
- Add `viewport-fit=cover`.
- Load Bootstrap before application-specific styles.
- Scope all map UI styling to `.mapApp`.
- Establish the fixed, clipped viewport.
- Remove hard-coded blue, white and warning colors.
- Eliminate negative control margins.
- Update About typography and spacing.
- Ensure all application-owned fallback text is Turkish.

### Step 3 — Create shared icons and controls

**New files**

```text
src/components/Map/icons.js
src/components/Map/Icon.jsx
src/components/Map/OpacitySlider.jsx
src/components/Map/OpacitySlider.css
```

- Implement the outline icon set.
- Replace text glyphs and inconsistent SVGs.
- Create the shared controlled opacity component.
- Keep existing `.slider`, `.opacityRow` and `.opacityValue` classes.

No package changes are required.

### Step 4 — Replace viewport and layout geometry

**Files**

```text
src/utils/viewport.js
src/utils/layoutRects.js
src/components/Map/Map.jsx
```

Retain:

```text
isSheetViewport()
readViewport()
subscribeViewport()
normalizeSheetState()
sheetVisibleHeight()
sheetMapPadding()
resolveSheetSnap()
computeLayout()
makeRect()
rectsIntersect()
rectIsInside()
rectBottom()
rectRight()
```

Implement the new height calculations, safe-area measurements, bottom-surface ownership and control variants.

Extend layout output with:

```js
{
    safeInsets,
    bottomSurface,
    bottomOccupied,
    bottomEdge,
    dockLeft,
    dockWidth,
    controlVariant,
    handleHitRect,
    timelineStrip,
    visibleMap
}
```

Keep existing rectangle keys and CSS variable names where the semantics still apply.

Publish new variables:

```text
--layout-viewport-height
--layout-dock-left
--layout-dock-width
--layout-bottom-occupied
--layout-credit-bottom
--layout-timeline-height
--layout-handle-center-x
--layout-handle-center-y
```

The existing `--layout-*` variables should remain the bridge between pure geometry and CSS.

### Step 5 — Coordinate map UI state

**File:** `Map.jsx`

- Default `panelOpen` to `false`.
- Avoid automatically opening the panel when rotating into panel layout.
- Render one catalog appropriate to the current layout.
- Add shared layer-information state.
- Keep one sharing control mounted.
- Add the bottom surface resolver.
- Place the timeline opener in the collapsed sheet and the desktop bottom anchor.
- Synchronize map padding after committed layout changes.
- Preserve the lazy-loaded gazetteer attribution callback.
- Preserve current share-link restoration and URL synchronization.

Do not replace the existing React class component with a new framework or state-management system.

### Step 6 — Rebuild map control styling and overflow

**Files**

```text
MapControls.js
MapControls.css
LabelsControl.jsx
LabelsControl.css
ShareButton.jsx
ShareButton.css
MapToast.jsx
```

Introduce the complete, compact, zoom-only, menu-only and hidden variants.

Retain:

```text
addMapControls()
showFlatView()
showHomeView()
MAP_CONTROL_LABELS
setLabelsVisible()
setCollapsed()
setHidden()
closeMenu()
remove()
```

Add `setVariant()` while maintaining compatibility with existing control calls.

Preserve native tracking, fullscreen and map interaction behavior.

### Step 7 — Implement the bottom sheet

**Files**

```text
MobileBottomSheet.jsx
MobileBottomSheet.css
src/utils/viewport.js
```

Implement:

- Independent collapsed-height measurement.
- Actual committed resting height.
- Clipped temporary drag geometry.
- Gesture ownership.
- Velocity sampling.
- Direction locking.
- Controlled top-of-list gesture handoff.
- Explicit keyboard expansion and collapse.
- Automatic collapse on layer selection.
- Safe-area-aware scrolling and footer padding.

Add:

```text
MobileBottomSheet.test.js
```

Test pure gesture decisions separately from DOM geometry.

### Step 8 — Simplify layer browsing

**Files**

```text
LayerPanel.jsx
LayerItem.jsx
ActiveLayers.jsx
LayerStatus.jsx
LayerInfo.jsx
ViewModeSwitch.jsx
ViewModeSwitch.css
Map.css
```

- Add chronological presentation ordering.
- Add category counts.
- Add year badges and readable presentation labels.
- Remove duplicated catalog controls.
- Implement active-layer accordion behavior.
- Implement reorder actions.
- Integrate the shared opacity component.
- Create one shared information dialog.
- Move view-mode options into settings.
- Remove empty-state clutter.

Keep `Layers.jsx` as the existing catalog compatibility re-export.

### Step 9 — Replace the timeline surface

**Files**

```text
Timeline.jsx
Timeline.css
src/utils/timeline.js
src/utils/timeline.test.js
```

Retain:

```text
buildTimeline()
candidatesFor()
pickLayerForYear()
timelineForCategory()
adjacentYearKey()
compareLayersForSelection()
planNoteForLayer()
```

Implement:

- Two-row fixed-height timeline.
- Integrated close button.
- Single filter control.
- Candidate chooser.
- Chronological horizontal rail.
- Dynamic edge fading.
- Automatic active-chip centering.
- Accessible keyboard navigation.
- Ownership tracking for timeline-enabled layers.
- Short landscape presentation.

Keep `Timeline` mounted across open and closed states to preserve its selection guard and ownership information.

Avoid recreating the component on every mobile surface transition.

### Step 10 — Refine comparison

**Files**

```text
MapComparison.jsx
MapComparison.css
src/services/comparisonService.js
```

Preserve the existing overlay architecture, request guard, camera mirroring, source override handling and keyboard utilities.

Implement:

- 56 px hit area.
- 44 px visible handle.
- True edge clipping with reachable handle positioning.
- Collision-aware labels.
- Shared visible-map geometry.
- Touch offset preservation.
- Integrated mobile exit action.
- Overlay cleanup when switching historical candidates.

Verify that changing candidates removes the previous overlay layer and source where appropriate. The overlay should retain only the currently compared imagery.

### Step 11 — Refine search and welcome

**Files**

```text
SearchBox.jsx
SearchBox.css
WelcomePanel.jsx
WelcomePanel.css
```

- Use the revised field and result hierarchy.
- Preserve the current search data pipeline, loading states and `placeContext()`.
- Keep search statuses in one surface.
- Introduce the compact selected-place panel.
- Integrate the welcome surface into bottom-surface ownership.
- Preserve the existing example layer, camera and first-visit storage.

### Step 12 — Accessibility and motion audit

**Files**

```text
src/utils/escapePriority.js
src/services/mapController.js
src/components/Map/MapControls.js
src/components/Map/Map.jsx
```

Add a shared reduced-motion utility.

Verify keyboard focus, dialog behavior, missing labels, invisible controls, screen reader updates, forced colors and reduced motion.

Check all map-control labels through `TURKISH_MAP_LOCALE`.

### Step 13 — Production verification

From `mapui/`:

```bash
npm test
npm run build
```

Run the existing Vitest suite and production Vite build.

Use the existing package manager and lockfile. Do not add a new UI framework, animation library, slider library or bottom-sheet dependency.

---

## 13. Existing contracts to preserve

### 13.1. DOM and CSS hooks

Retain the following identifiers wherever the corresponding interface remains present.

| Component | Existing hooks |
|---|---|
| Map | `.mapApp`, `.mapContainer`, `.is-sheetLayout`, `.is-panelLayout`, `.is-sheetOpen`, `.is-sheetFull` |
| Sidebar | `#mapSidePanel`, `.sidePanel`, `.sidePanel-header`, `.sidePanel-body`, `.menuButton` |
| Sheet | `.mobileSheet`, `.mobileSheet-collapsed`, `.mobileSheet-half`, `.mobileSheet-full`, `.isDragging` |
| Sheet header | `.mobileSheetHeader`, `.mobileSheetGrabber`, `.mobileSheetGrabberBar`, `.mobileSheetSummary` |
| Sheet body | `#mobileSheetBody`, `.mobileSheetBody`, `.mobileSheetActions`, `.mobileSheetAction` |
| Layer catalog | `.accordion__button`, `.accordion__panel`, `.layerList`, `.layerItem`, `.layerRow`, `.layerToggle` |
| Active layers | `.activeLayers`, `.activeLayersList`, `.activeLayerItem`, `.isTop`, `.activeLayerActions` |
| Layer state | `.layerStatus`, `.layerStatus-loading`, `.layerStatus-error`, `.retryButton` |
| Information | `.infoButton`, `.layerInfoDialog`, `.layerInfoContent`, `.layerInfoList` |
| Range | `.slider`, `.opacityRow`, `.opacityValue`, `.mobileSheetOpacity` |
| Search | `.searchBox`, `.searchInput`, `.searchDropdown`, `.searchOption`, `.searchResultPanel` |
| Search accessibility | `#place-search-listbox`, `place-search-option-*` |
| Comparison | `.mapComparison`, `.mapCompareOverlay`, `.compareLine`, `.compareHandle`, `.compareLabel`, `.compareExit` |
| Timeline | `.timelineRoot`, `.timelineToggle`, `#timelinePanel`, `.timelinePanel`, `.timelineYears`, `.timelineYear`, `.timelineChooser` |
| Controls | `.mapControlColumn`, `.mapControlGroup`, `.mapControlMore`, `.mapControlPopover` |
| Other | `.welcomePanel`, `.shareButton`, `.mapToast`, `.labelsRoot`, `.mapboxLogo`, `.srOnly` |

Retain accessible layer checkbox names derived from `layer.displayName`. For example, the `1940` checkbox must still be discoverable through its exact accessible name.

Use separate descriptive elements for the visual year badge, category and presentation name where necessary.

### 13.2. Application behavior

Preserve:

- All 37 layer IDs and source mappings.
- `#v=1` shared URL format.
- Camera restoration.
- Per-layer opacity serialization.
- Bring-to-front ordering.
- Error classification and retry.
- Source creation on demand.
- Historical source suppression at startup.
- Search normalization for Turkish characters.
- Current and approximate year helpers.
- Null-year handling.
- Comparison request cancellation.
- Overlay cleanup on exit and unmount.
- Local search and gazetteer attribution.
- Geolocation tracking.
- Fullscreen support.
- Original-image links.
- About dialog and project credits.

### 13.3. Test migration

Existing geometry assertions that intentionally change include:

| Existing assertion | New expectation |
|---|---|
| Desktop fine-pointer size 32 px | 44 px |
| Full sheet height 88% | 80%, capped by usable geometry |
| Mobile timeline positioned above sheet | Timeline owns the bottom anchor |
| Expanded timeline requires separate toggle rectangle | Close action is inside timeline |
| Mobile share moves into expanded header | Fixed top-left share |
| Desktop share lives inside open panel | Fixed top-right share |
| Three control groups at every viewport | Adaptive group structure |
| Desktop panel open on initial load | Closed on initial load |
| Mobile welcome minimum height 180 px | Compact 156 px target with measured text fallback |
| Preview rectangle only on panel layouts | Preview rectangle at every width ≥900 px |

Update these assertions explicitly. Do not weaken general collision checks or remove tests covering existing product behavior.

---

## 14. Acceptance checklist

The redesign is ready for approval only when the following conditions pass.

### 14.1. Screenshot matrix

Capture every applicable state at:

| Viewport | Purpose |
|---|---|
| 320 × 568 | Minimum-width and short-height stress test |
| 375 × 667 | Small phone |
| 390 × 844 | Primary phone |
| 430 × 932 | Large phone |
| 667 × 375 | Landscape phone |
| 768 × 1024 | Portrait tablet |
| 820 × 1180 | Larger portrait tablet |
| 900 × 1200 | Preview reservation crossover |
| 1024 × 768 | Landscape tablet |
| 1366 × 768 | Laptop |
| 1440 × 900 | Primary desktop |
| 1920 × 1080 | Large desktop |

For each layout, capture:

```text
01-welcome
02-map-idle
03-sheet-half / panel-open
04-sheet-full / panel-category
05-active-layer
06-layer-info
07-compare
08-search
09-timeline
10-compare-timeline
11-multiple-layers
12-layer-error
13-labels
14-controls-overflow
15-search-selected-place
16-timeline-multiple-images
17-opacity-zero
18-compare-left-edge
19-compare-right-edge
```

Repeat critical states with preview reservations and representative safe areas.

### 14.2. Visual quality

- [ ] The map is the dominant visual element at startup.
- [ ] The interface has a consistent warm charcoal and ochre identity.
- [ ] No generic blue selection blocks remain.
- [ ] White map-control groups have been removed.
- [ ] All icons share a coherent stroke, size and visual weight.
- [ ] No essential text is smaller than 12 px.
- [ ] No unnecessary empty-state paragraph occupies the idle map.
- [ ] No disabled compare action appears before selecting a layer.
- [ ] No decorative dashboard cards appear.
- [ ] No classic website navigation appears.
- [ ] Shadows remain subtle over satellite imagery.
- [ ] Historical paper maps retain their original colors.
- [ ] All Turkish characters display correctly.

### 14.3. Mobile bottom sheet

- [ ] Idle height is 64 px plus safe area.
- [ ] Active height is 152 px plus safe area at default text size.
- [ ] The active sheet contains no blank space below its controls.
- [ ] The sheet occupies exactly the committed height.
- [ ] The whole page remains stationary.
- [ ] The search bar remains visible after selecting a layer.
- [ ] Map controls remain within the viewport.
- [ ] Half and full screenshots show their actual corresponding states.
- [ ] The half state exposes all three categories.
- [ ] Selecting a category expands directly to its list.
- [ ] Selecting a layer automatically returns to compact mode.
- [ ] Slow dragging follows the finger accurately.
- [ ] Short, fast flings advance predictably.
- [ ] The sheet can be interrupted during settlement.
- [ ] Pulling down from the top of the list collapses the sheet.
- [ ] Scrolling within the list does not move the map.
- [ ] Moving opacity never drags the sheet.
- [ ] All states are reachable without dragging.
- [ ] Tablet sheet width does not exceed 560 px.

### 14.4. Timeline

- [ ] Opening the mobile timeline replaces the sheet.
- [ ] Mobile timeline height is 112 px plus safe area.
- [ ] The timeline never wraps years onto a second line.
- [ ] Filters do not wrap into additional rows.
- [ ] There is no separate floating close pill.
- [ ] Year scrolling has native momentum.
- [ ] Both scrollable edges have deliberate fading.
- [ ] Fades disappear at their respective boundaries.
- [ ] The active year centers automatically.
- [ ] Free scrolling does not select years.
- [ ] Selecting a year preserves the camera.
- [ ] The five-image 1928 group remains usable.
- [ ] The two 1934 candidates are distinguishable.
- [ ] Approximate dates retain their `~` marker.
- [ ] Undated layers remain available through the catalog.
- [ ] `Bugün` restores current satellite imagery.
- [ ] Independently opened layers survive timeline browsing.
- [ ] The timeline works during comparison.

### 14.5. Comparison

- [ ] A new comparison opens at 50%.
- [ ] A restored shared link preserves its divider position.
- [ ] The visible handle is 44 px in diameter.
- [ ] The hit area is at least 56 × 56 px.
- [ ] The handle remains entirely visible at 0%, 50% and 100%.
- [ ] Both sides can be reached with touch.
- [ ] The handle never collides with search, map controls, credits or timeline.
- [ ] The historical label identifies the selected image.
- [ ] `Bugün` is used consistently for the current view.
- [ ] Comparison can be closed through a clearly visible action.
- [ ] The map remains pannable outside the handle.
- [ ] Opacity changes update the historical side.
- [ ] Rapid year changes display the latest requested image.
- [ ] The two images remain geographically aligned during movement.
- [ ] No duplicate satellite source is added.
- [ ] Overlay map and listener cleanup still pass existing tests.

### 14.6. Layer management

- [ ] A layer has one canonical opacity control in each visible management surface.
- [ ] Catalog rows do not repeat active-layer actions.
- [ ] The top layer is obvious when multiple layers are open.
- [ ] Reordering updates both the interface and map draw order.
- [ ] Reopening a layer previously closed at 0% restores 100%.
- [ ] Shared links can restore an explicit 0% setting.
- [ ] A failed source offers retry without breaking the map.
- [ ] Expected empty historical coverage does not produce false network warnings.
- [ ] Information opens directly from the compact active-layer state.
- [ ] Information screenshots contain an actual visible dialog.
- [ ] No invented metadata is displayed.
- [ ] Technical source identifiers are behind a disclosure.

### 14.7. Search and controls

- [ ] `kizilay` finds `Kızılay`.
- [ ] `kecioren` finds `Keçiören`.
- [ ] Result context identifies the type and location where available.
- [ ] The input remains 16 px on mobile.
- [ ] Keyboard selection scrolls the active result into view.
- [ ] Search and selected-place results never stack unnecessarily.
- [ ] Lazy-loaded street results do not erase valid place results.
- [ ] The virtual keyboard cannot obscure the active search interface.
- [ ] Share works from every ordinary map state.
- [ ] Location tracking and fullscreen remain operational.
- [ ] All tools remain accessible through `Diğer` when their rail buttons collapse.
- [ ] Attribution survives search and label-data loading.

### 14.8. Accessibility

- [ ] Every application-controlled interactive target is at least 44 × 44 px.
- [ ] Normal text meets WCAG AA contrast requirements.
- [ ] Essential graphical indicators meet 3:1 contrast.
- [ ] Focus indicators are visible against both map and glass.
- [ ] No focused control is clipped.
- [ ] No duplicate accessible catalog or dialog IDs exist.
- [ ] Escape closes exactly one interface level.
- [ ] Dialogs restore focus to a visible control.
- [ ] All dragging interactions have button or keyboard alternatives.
- [ ] Screen readers announce meaningful state changes without continuous noise.
- [ ] Native range semantics remain available.
- [ ] Reduced motion affects both CSS and JavaScript.
- [ ] Enlarged text does not hide essential actions.
- [ ] VoiceOver and TalkBack can complete the basic comparison flow.

### 14.9. Geometry verification

Automate the following checks after every settled interaction.

```js
expect(window.scrollY).toBe(0);
expect(window.scrollX).toBe(0);

expect(document.documentElement.scrollWidth)
    .toBeLessThanOrEqual(viewportWidth + 1);

expect(document.documentElement.scrollHeight)
    .toBeLessThanOrEqual(viewportHeight + 1);
```

For every visible independently positioned control:

```js
expect(rect.left).toBeGreaterThanOrEqual(0);
expect(rect.top).toBeGreaterThanOrEqual(0);

expect(rect.right)
    .toBeLessThanOrEqual(viewportWidth + 1);

expect(rect.bottom)
    .toBeLessThanOrEqual(viewportHeight + 1);
```

Check positive-area intersections between unrelated control groups using the existing `rectsIntersect()` helper.

Explicitly verify:

```text
Search × control rail
Search × share
Search × comparison exit
Comparison labels × search
Comparison labels × controls
Comparison handle × controls
Comparison handle × timeline
Comparison handle × sheet
Timeline × preview reservation
Sheet × preview reservation
Panel × preview reservation
Logo × preview reservation
Credits × bottom surface
Toast × active interaction
```

Capture sheet states only after the requested `.mobileSheet-*` class is present and the bounding rectangle has stabilized across two animation frames.

Capture layer information only after:

```js
document.querySelector('.layerInfoDialog[open]')
```

returns a visible dialog containing the expected layer identity.

Test geometry against actual rendered DOM rectangles as well as `computeLayout()` output.

---

## 15. Review priorities

| Priority | Requirement |
|---|---|
| P0 | Eliminate mobile blank-panel and viewport displacement failures |
| P0 | Keep the comparison handle fully reachable |
| P0 | Establish one mobile bottom surface |
| P0 | Preserve map behavior, attribution and accessibility |
| P1 | Implement the compact timeline with reliable horizontal scrolling |
| P1 | Establish the unified dark-glass visual system |
| P1 | Remove duplicated layer controls and unnecessary settings |
| P1 | Implement adaptive controls and tablet geometry |
| P2 | Refine transitions, focus restoration and secondary details |

The next design review begins with the **375 × 667 active-layer, comparison and timeline screenshots**. These three states expose the most important failures in the current interface.

The redesign succeeds when a first-time visitor can open Harita Ankara, find their neighborhood, choose a historical image and compare it with today without learning technical terminology or fighting the bottom interface.