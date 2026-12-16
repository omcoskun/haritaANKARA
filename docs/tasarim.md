# Harita Ankara — "Pafta" design: build spec

Prototype: `mapui/design/index.html` with `sade.css`, `sade.js`, `cetvel.js`, `harita.js` and
`fonts/` beside it, served at `http://localhost:4190/design/index.html`. It runs on the real
map, the real tilesets and the real catalog, and imports the app's helpers read-only. Nothing
in `mapui/src/` was changed. Turkish strings in this document are exact; use them as written.

Contents: [Revision 2](#revision-2) · 1 Concept · 2 Layout · 3 Decisions · 4 Tokens · 5 The time
ruler · 6 The sheet on the map · 7 States · 8 Components · 9 Surfaces and focus ·
10 Breakpoints · 11 What was removed · 12 Accessibility · 13 Link format · 14 Build breakdown ·
15 Notes for production · 16 Checks

## Revision 2

The owner approved round 1 and asked for four things. Everything they touch is marked
**[R2]** in the text below; anything not marked is unchanged from round 1. The prototype has
one new file, `mapui/design/grup.js`. What changes in which part of the build is listed in
[14.1](#141-revision-2-what-changes-in-which-part).

| # | Request | Decision in one line |
|---|---|---|
| 1 | Fewer details: no source, no size in km | Gone everywhere. Type and year stay. The info card is a short label, not a table. |
| 2 | The Mapbox logo stays at the bottom left | It never moves up. A card that opens there lies over it. |
| 3 | The images of one year can be open together | Years whose sheets show different ground open together; one sheet alone is one tap away. No layer list, no order, no second opacity. |
| 4 | Keep it simple, keep the quality | No new control anywhere: one new row in an existing list, one new word on an existing chip. |

### R2.1 Fewer details

The source ("Mapbox · …") and the extent ("7,5 × 8,2 km") are gone from every place: caption,
chooser, all-layers list, info card, spoken texts. Type and year stay.

- Caption line 3 is now the type alone, and only when the sheet has a name of its own
  ([8.1](#81-caption-künye--band-left)).
- List rows: name, then type ([8.3](#83-chooser-card), [8.8](#88-all-layers)).
- The info card has no table any more. It reads as a short label: the name, one line
  "type · year", the notes, the two actions ([8.5](#85-info-card)). Two rows of "label: value"
  looked like a form with most of its fields missing; one line says the same and the card ends
  up shorter.
- Section [11](#11-what-was-removed-and-where-each-function-went): the scale-bar row no longer
  points at an extent text.

### R2.2 The Mapbox logo keeps its place

The logo no longer rides up when a card opens. It stays at the bottom left of the map and a
card that opens there (chooser, opacity, info) lies over it ([2](#2-layout),
[8.9](#89-notice-chip-toast-credits-about), [9](#9-surfaces-and-focus)). While it is covered
it is taken out of the tab order and hidden from screen readers. The "©" button and the notice
chip still step aside as before. The all-layers drawer on wide screens narrows the visible
map, so the logo sits at the bottom left of what is left of it: it moves sideways with the
map's edge, never up, and is never under the drawer. In the overlap check the logo under an
open card is the one new allowed case ([16](#16-checks-made-on-the-prototype)).

### R2.3 The sheets of one year, together

**Rule: sheets of one year that show different ground are shown together; sheets that show
the same ground take turns.** ([3](#3-decisions),
[6.5](#65-the-sheets-of-one-year-together))

| Stop | Sheets | Decision | Why |
|---|---|---|---|
| 1939 | 5 air photos: Ulus, Yenişehir, Kızılay, Gar, Kale | **together** | Different places. Yenişehir and Kızılay are neighbouring frames that share an edge, Ulus and Kale meet at theirs. |
| 1936 | 2 plans: Orman Çiftliği, Kale | **together** | Two places 5 km apart. |
| 1934 | map + air photo of Kızılay | **together** | The photo is a small inset (1 % of the map) and shows what the map cannot. |
| 1957 | plan + air photo | **together** | The same, smaller still (0,05 %). |
| 1937 | Jansen 1/10 000 and 1/2 000 | take turns | One city drawn at two scales. The inner plan takes a tenth of the outer one, exactly its centre: laid on top it blanks the part of the big plan everyone looks at, and at the zoom where the big plan is read it is itself only a pale patch. |
| 1928 | 5 Jansen plans | take turns | The same ground five times, nested and repeated: three of the five would be hidden outright. |
| 1924, 1960 | the same map twice | take turns | One would hide the other completely. |
| Tarihsiz | the illustrated map | alone | Not a year. Should more undated sheets come, they take turns: shown together they would look like one moment, which nobody knows them to be. |

**Where the years of the once undated sheets come from** (researched 2026-12-15):

- **Gar and Kale, 1939:** printed under both photos on the scanned book pages
  (`rawImages/havaGar.jpg`, p. 57, and `havaKale.jpg`, p. 58: "1939 · Ankara · General Command
  of Mapping Collection").
- **Hacettepe, ~1975:** the same photo is figure 2 of Melda Açmaz Özden's chapter in the VEKAM
  book on Sabih Kayan, dated "1970'li yıllarda". The faculty building in it was finished in
  1972. So it lies between 1972 and 1979; ~1975 is the middle, not a known year. The "1950" in the file name
  is wrong.
- **Resimli Ankara, undated:** a present-day drawing signed "Cin Ali", in the repository since
  September 2020. It is drawn after the Ankara of about 1970, which is not a date of the sheet.

- **Default.** At a year that can be shown together, together is what the visitor gets. It is
  the honest answer to "what is there from 1939", it needs no tap, and it no longer depends on
  where the camera happens to be.
- **Order without an order control.** The smaller sheet lies on top of the larger one, because
  the smaller one is the more detailed one. Nothing to arrange, nothing to learn.
- **One sheet alone.** The chooser gets one new first row, "Hepsi birlikte". The other rows
  are the sheets as before; choosing one shows that sheet alone. It is still a pick-one list:
  no checkboxes, no layer list, no order ([8.3](#83-chooser-card)).
- **Caption and chip.** Together: "1939" / "5 hava fotoğrafı" / the names, chip "Hepsi".
  Alone: as round 1, chip "2/3" ([8.1](#81-caption-künye--band-left)).
- **Ruler pile.** Every mark of the pile is filled while the year is shown together; one mark
  when a sheet is shown alone ([5.3](#53-drawing)).
- **Opacity, compare.** One value and one divider for the whole year: the year against today,
  never one sheet against another ([8.4](#84-opacity-card), [8.6](#86-compare)).
- **Info.** For a year together the card lists the sheets ([8.5](#85-info-card)).
- **Camera.** The same rule as for one sheet, applied to the group; a fit frames the box
  around all its sheets. A sheet that ends up smaller than 44 px gets a ring so that it is
  not missed; pressing the ring goes to it ([6.2](#62-the-camera-rule)).
- **Fast drag.** Unchanged in feel: all thumbnails of the year appear in the same frame, the
  sharp tiles follow when the needle rests
  ([6.1](#61-two-steps-small-picture-then-sharp-tiles)).
- **Link.** `#yil=1939` is the year together, `#katman=<id>` is one sheet alone. Round-1 links
  keep working ([13](#13-link-format)).
- **Spoken value.** "1939, 5 hava fotoğrafı birlikte." ([5.5](#55-keyboard-and-screen-readers))

**Two historical layers of different years at once is still "no"**, for the same reason as in
round 1.

### R2.4 Found on the way

- While comparing, an open card and the divider keep out of each other's way: a card that
  stands under the knob stays below it, and a year tag that a card would cut in half steps
  aside ([8.6](#86-compare)). Round 1 never opened a card while comparing in its checks; with
  "compare a year, then pick one of its sheets" that became an everyday sequence.

## Revision 3: several years at once

The owner asked for it back: pictures of different years on the map at the same time. Marked
**[R3]** where it changes a rule below. The app is the reference; the prototype in
`mapui/design/` shares the CSS but does not implement it.

**The rule in one line:** the ruler holds the top year; up to two more years lie under it, and
each has its own visibility.

- **A selection** is what the ruler can show at one stop: one sheet, or a year together (R2.3).
  At most three lie on the map (`EN_COK`). They are stacked in the order they were added; the
  last one added is on top. There is no reordering.
- **Adding.** The card "Görünürlük" ends with the row **"+ Başka yıl ekle"** (48 px). It opens
  the drawer of 8.8 with the title "Başka yıl ekle", a plus on every row and the close button
  "Eklemekten vazgeç". Years that are on the map say "Ekranda" and do nothing
  (`aria-disabled`, still focusable). Under "Tümü" a together year starts with the row "Hepsi
  birlikte". Choosing a row puts the year on top at **50%** and returns to the card, where its
  slider has the focus. Close and Esc return to the card without a change.
- **Adding from "Tüm katmanlar".** The normal list shows how to stack years without first going
  through the card. Each row keeps its action (show that sheet alone) and gets a separate 52 px
  plus at its end (a 28 px ink circle, `aria-label` "1924, Harita, üstüne ekle", "haritaya ekle"
  on today). A row whose year is already on the map has no plus; with three years no row has one.
  One line under the title, in the caption grey, says what is there, top first: on today "+ ile
  en fazla 3 yılı üst üste açabilirsin.", with one year "Haritada 1939. + ile üstüne başka yıl
  ekle, en fazla 3.", with several "Haritada 1940, 1939. 1 yıl daha eklenebilir." / "… En fazla
  3 yıl." and the underlined button "Düzenle", which opens the card. A plus puts the year on top
  at 50% like the add drawer. Wide screen: the list stays open beside the map and the row of
  that sheet gets the focus. Phone: the first year closes the list like a row does; a further
  year hands over to the card, whose top slider gets the focus. The surface opens only on demand.
- **The card with several years.** One row of 70 px per year, the top one first with the 4 px
  kiremit stripe: "1940 · Harita", its value, its slider, a 44 px ×. The head has no value. The
  rows scroll, the foot stays: "Başka yıl ekle" (at three: "En fazla 3 yıl") and "Yalnız
  üsttekini göster" (back to one year at 100%). After × the nearest slider gets the focus.
  Removing the top year makes the next one the top one and moves the needle to it. With one year
  left the card is the one of 8.4 again.
- **The ruler** moves only the top year; the years under it stay. Their marks have an ink outline
  on paper, and their labels are ink and placed first. Passing over a year that lies below shows
  it once, on top; moving on puts it back below. The map keeps its view while several years are
  shown, unless nothing of the top one would be visible. Letting go on "Bugün" clears all.
- **Elsewhere.** The caption's third line is "Altta 1939 ve 1924". The tool "Görünürlük" carries
  the number of years at the corner of its icon. The chooser changes the top year only; a row of
  "Tüm katmanlar" shows that sheet alone. In "Tüm katmanlar" every sheet on the map is marked, the
  stripe is kept for the top one. The info card is titled "Ekrandaki görüntüler" and lists the
  years. While comparing, the left tag says "Geçmiş" and the divider runs over all of them. The
  notice "outside the view" comes only when none of them is in view.
- **Link:** `l=1924,yil-1939*60,1940*50`, the lowest first, the ruler's year last. `yil-<key>` is
  a year together.
- **Not built, on purpose:** checkboxes in the lists, dragging to reorder, a permanent plus
  button, more than three years, opacity per sheet of one year.

## 1. Concept

**Pafta** (the map sheet). The screen is one sheet of a map, and the interface is that sheet's
printed margin. A single paper-coloured band along the bottom edge carries the **time ruler**:
a scale whose marks are the archive itself, from the earliest sheet to "Bugün", with a red
needle and a labelled handle, like the dial of an old radio. Beside the ruler sits the sheet's
caption (künye): the year, what kind of image it is, and its name. Moving the needle changes
what is printed on the sheet above. Nothing else is permanent except a small title plate;
every other function is attached to the caption, shown only while a historical sheet is on
screen, or folded behind the title.

The character comes from the material, not from a dashboard: warm paper, blue-black ink and
one accent, the brick red of Ankara's roof tiles ("kiremit"). The typeface is Jost, a
geometric face in the tradition of the late 1920s, the years of the Jansen plan and the new
capital. Surfaces are flat, sharp-cornered paper tags with a one-pixel ink border; there is
no dark glass, no blur, no glow and no stack of round buttons.

## 2. Layout

Two regions, always: the **stage** (the map, everything floating on it) and the **band** (a
normal block below the map, never floating over it, so nothing on the map can collide with
the ruler).

```
Phone (two-row band)                     Desktop, 1200 px and wider (one-row band)
+--------------------------------+       +------------------------------------------------------+
| [= HARİTA ANKARA | search]     |       | [= HARİTA ANKARA | search]                       [+] |
|                                |       |                                                  [-] |
|            the map             |       |                      the map                         |
|                                |       |                                                      |
| (notice)                       |       | (notice)                                             |
| mapbox                     (c) |       | mapbox                 (c) Mapbox (c) OSM (c) Maxar… |
+================================+       +======================================================+
| 1940                 [<>|o|i]  |       | 1940  Harita      |  ..:.|.:..|..:...  | [Karşılaştır |
| Harita                         |       |                   |  1924   1940  Bugün|  Görünürlük  |
| ..:.|.:...|..:....|.....o      |       |                   |                    |  Bilgi]      |
| ?  1924   [1940]      Bugün    |       +------------------------------------------------------+
+--------------------------------+
```

| Part | Where | When it shows |
|---|---|---|
| Title plate: menu button "HARİTA ANKARA" + search button | top left of the stage | always (replaced by the search field while searching) |
| Zoom buttons | top right of the stage | only at width ≥ 768 px and height ≥ 481 px |
| Mapbox logo | bottom left of the stage | always. **[R2]** It never moves up: a card that opens there lies over it |
| Credits: "©" button, or the full strip | bottom right of the stage | always (strip on roomy mouse screens, button elsewhere) |
| Notice chip | bottom left, above the logo | only on a load error or when the sheet is off screen |
| Cards (chooser, opacity, info) | rise from the band's top edge, **[R2]** over the logo | one at a time, on request |
| Caption | band, left | always |
| Time ruler | band, full width on phones, centre column on wide screens | always |
| Tools: Karşılaştır, Görünürlük, Bilgi | band, right | only while a historical sheet is shown; at "Bugün" a one-line hint takes their place |

## 3. Decisions

- **The ruler is the interface.** It is never hidden, collapsed or covered. Cards rise above
  the band; the all-layers list covers the map on phones but leaves the band in place.
- **[R2] One position in time shows one sheet, or the sheets of one year together.** Sheets
  of one year that show different ground lie on the map together, the smaller on top of the
  larger; sheets that show the same ground take turns (section 6.5). The visitor never
  arranges anything: there is no layer list, no order and no second opacity control. Two
  historical layers of **different years** at once: still **no**, because that is what would
  bring those three things back. Comparing is done against today (divider or opacity). The
  all-layers list jumps between sheets; it does not stack them.
- **Flat, north-up map.** The tilted, rotated start view is gone, and with it the compass and
  the rotation gestures. Old sheets are read as sheets, and the divider and the sheet frame
  stay rectangular.
- **The camera helps but does not take over.** Choosing a sheet moves the camera only when
  the sheet would otherwise be missed or be too small to read (section 6.2).
- **Every sheet has a small picture that appears at once.** A fast drag shows each sheet
  immediately as a soft thumbnail; the sharp tiles follow when the needle rests (section 6.1).
- **Undated sheets live on the ruler,** as a pile at the far left on a dashed lead-in, marked
  "?" on the scale and "Tarihsiz" on the handle. No separate place to learn.
- **Approximate years are printed as such:** "~1928" or "~1960" in the caption, lists and info
  card (the sheet of the 1960s sits on the 1960 stop as "~1960", named "1960’lar"), and
  "~1930" on the scale when every sheet of that stop is approximate. Read aloud, "~" becomes
  "yaklaşık".

## 4. Tokens

### Colour

| Token | Value | Use |
|---|---|---|
| `--kagit` | `#F4EEE1` | paper: band, plate, cards, drawer |
| `--kagit-2` | `#E9E0CD` | hover, selected search result |
| `--kagit-3` | `#D6CBB3` | hairlines inside cards, empty part of a slider track |
| `--beyaz` | `#FFFDF8` | current row in a list, slider thumb, inner ring of the focus mark |
| `--murekkep` | `#1A2130` | ink: text, borders, the ruler handle, pressed tools |
| `--murekkep-2` | `#454D5E` | secondary text |
| `--murekkep-3` | `#5C6474` | scale labels and resting sheet marks on the ruler |
| `--kiremit` | `#B4391F` | the one accent: needle, active sheet marks, sheet frame, current-row bar, progress line, notice stripe |
| `--kiremit-koyu` | `#8E2A14` | handle while dragging, "changed" state of the opacity tool |
| (page) | `#0B0F17` | behind the map before tiles arrive |

Contrast (WCAG ratio): ink on paper 13.9, on paper-2 12.3, on white 15.8; ink-2 on paper 7.3,
on paper-2 6.5; ink-3 on paper 5.2, on paper-2 4.5; kiremit on paper 5.1, on white 5.8;
kiremit-koyu on paper 7.3; paper on ink 13.9; paper on kiremit-koyu 7.3. **No text is ever
printed directly on imagery:** every label over the map sits on an opaque paper tag (the
credits strip is paper at 92 % and still reaches 12:1 over white imagery).

Shadow for tags over the map: `--golge: 0 1px 0 rgba(26,33,48,.3), 0 8px 22px rgba(8,12,20,.32)`.

### Type

Jost variable (weights used: 400, 500, 600), self-hosted as two WOFF2 files, latin 26 kB and
latin-ext 17 kB, with `fonts/OFL.txt` (SIL Open Font License 1.1). Fallback stack:
`'Jost', 'Avenir Next', 'Segoe UI', system-ui, sans-serif`. Years use `tabular-nums`.

| Token | Size | Use |
|---|---|---|
| `--y-kucuk` | 12 px | scale labels (500), small caps divider |
| `--y-alt` | 13 px | secondary lines, handle (600), plate title (600, tracking 0.16em) |
| 14 px | | tool names, buttons, notice |
| `--y-govde` | 15 px / 1.35 | body, list rows |
| 16 px | | search input (avoids zoom-on-focus on iOS) |
| `--y-baslik` | 17 px | drawer title, year column in lists |
| `--y-yil` | 27 / 30 / 34 px, weight 500 | the year in the caption (below 400 px / 400 px and up / 768 px and up; 26 px in short landscape) |

### Space, shape, motion

- Spacing: `--b1` 4, `--b2` 8, `--b3` 12, `--b4` 16, `--b5` 24 px. Edge margin `--kenar`
  12 px (16 px from 640 px).
- Touch target `--dokunma`: 44 px minimum in both directions for every control.
- Corner radius `--yaricap`: 2 px. Borders: 1 px ink. The band's top edge is a double rule
  (2 px ink, then a 1 px line at 30 % ink).
- Motion: `--hiz-1` 120 ms (colour, label fade), `--hiz-2` 200 ms (needle settling, switch),
  `--hiz-3` 320 ms; easing `--egri: cubic-bezier(.2,.7,.2,1)`. Map: sheet cross-fade 260 ms,
  camera fit 900 ms, fly to a place 1100 ms, zoom step 260 ms.
- Reduced motion: all CSS transitions and animations are cut to nothing, map fades are 0 ms,
  the camera jumps, the progress line becomes a still bar.
- Focus mark `--odak`: three rings, white 2 px, ink 3 px, white 2 px
  (`0 0 0 2px beyaz, 0 0 0 5px murekkep, 0 0 0 7px beyaz`), visible on paper and on imagery.
  Shown with `:focus-visible` only. In forced-colours mode: `outline: 3px solid Highlight`.
- Layer order on the stage: map 0, compare map 1, divider 5, corner tags and dock 10, plate
  and its panels 12, all-layers drawer 20; the band 30; toast and dialog above.

## 5. The time ruler (`cetvel.js`)

### 5.1 Stops

Built from the catalog at start, never hard-coded:

1. One **undated** stop if any layer has `year === null` (today: 1 sheet). Handle text
   "Tarihsiz", scale label "?".
2. One stop per distinct year, from `buildTimeline(layers)` (today: 22 years, 1924–2018).
   The label is the year, with "~" in front when every sheet of that year is approximate.
3. **"Bugün"**: the last stop, no sheet, the satellite image.

Each stop knows its sheets in catalog order. Today that makes 24 stops. **[R2]** A year stop
also knows its `pile` (the same sheets in drawing order, largest first) and whether it is
shown `together` (section 6.5); both are worked out once at start from the sheets' bounds.

### 5.2 Spacing

Track width `W`, end padding 16 px, usable width `U = W − 32`. With `n` stops there are
`n − 1` gaps.

- The gap between the undated stop and the first year is a fixed **break**:
  `min(B, U/(n−1) + 16)` where `B = max(24, ⌈w("?")/2 + w(first year label)/2 + 10⌉)`, so that
  "?" and the first year can both be printed. It carries no elapsed time.
- The other gaps share `S = U − break`. With `even = S / gaps`, every gap gets a minimum of
  `even × share`, where `share` is 0.85 when `even ≤ 16 px`, 0.55 when `even ≥ 32 px`, and
  linear in between. What is left of `S` is divided in proportion to the years that passed
  between the two stops ("Bugün" counts as the current year).

Result: on a 320 px phone the stops are almost evenly spaced (each one can be hit, the
smallest gap is about 10 px); on a desktop the scale shows the real rhythm of the archive,
dense in the 1930s and sparse after 1972.

### 5.3 Drawing

Track height 64 px (68 px from 768 px, 60 px in short landscape). The baseline lies 30 px
above the bottom of the track.

- **Baseline:** 1 px ink from the first year to "Bugün"; from the undated stop to the first
  year it is dashed (2 on, 3 off).
- **Tick:** 5 px below the baseline at every stop except "Bugün".
- **Sheet marks:** one small rectangle per sheet, piled upward from the baseline, so a year
  with five sheets visibly carries five. Width `clamp(5, narrowest gap − 3, 12)` px; vertical
  step `clamp(4, (baseline − 8) / tallest pile, 6)` px, mark height step − 2. Resting marks
  are ink-3. On the active stop the marks turn paper with a kiremit outline, and the sheet
  that is on the map is filled kiremit. **[R2]** While a year is shown together, every mark
  of its pile is filled: the pile on the ruler shows what lies on the map.
- **"Bugün":** a ring of 4 px radius on the baseline (paper fill, 1.5 px ink), filled kiremit
  when active.
- **Needle:** a 2 px kiremit line from the top of the track to 6 px below the baseline.
- **Handle:** an ink tag, 24 px high, directly under the baseline, with the active stop's
  label (13 px, 600, paper) between two small arrowheads. It is centred on the needle but
  never leaves the track (at the ends it stops and the needle moves on alone). While
  dragging it turns kiremit-koyu and gains a shadow.
- **Scale labels** (12 px, 500, ink-3, 20 px below the baseline), chosen at layout: first
  "Bugün", then "?", then the first year, then again and again the stop farthest from all
  labels placed so far, until no label fits with an 8 px gap. On every move, labels the
  handle would touch (5 px) are hidden, and the hole is filled with the nearest labels that
  fit, so there is never a long unlabelled stretch beside the handle. Labels fade in 120 ms.

Layout is recomputed on resize (ResizeObserver on the track) and once the font has loaded.

### 5.4 Pointer (mouse, touch, pen)

- The whole track is the target (`touch-action: none`, `cursor: ew-resize`, pointer capture),
  not only the handle. Pressing anywhere puts the needle under the pointer.
- While the pointer is down the **needle follows it continuously**, clamped between the first
  and the last stop. There is no inertia.
- The active stop is the stop nearest to the needle (it changes halfway between two stops).
  The moment it changes, in the same frame: the handle text, the caption, the pile marks, the
  spoken value and the map preview all change (`onPreview`).
- If the needle stays on the same stop for **140 ms**, the sharp tiles of that sheet
  (**[R2]** of every sheet of a year together) are requested
  (`onCommit(index, {final: false})`). The camera stays where it is, unless nothing at all of
  what the stop shows is on screen.
- **The handle's own arrows work.** Pressing the handle does not move the needle; a tap on its
  left half goes one stop back, on its right half one stop on, with a final commit. Moving
  5 px or more makes it a drag. The handle slides away under a resting finger, so a tap within
  900 ms and 16 px of the last one keeps the direction. At the first and last stop the arrow
  that leads nowhere is faded (`ilk`, `son`).
- On release (or `pointercancel`) the needle and handle **snap** to the active stop in 200 ms
  and the final commit runs (`onCommit(index, {final: true})`), which may move the camera
  (section 6.2). A tap is a press and release: the needle jumps to the nearest stop.
- The first touch of the ruler starts fetching the thumbnails if that has not begun yet.

### 5.5 Keyboard and screen readers

A native `<input type="range" min="0" max="22" step="1">` (max = number of stops − 1) lies
invisibly over the ruler (`opacity: 0; pointer-events: none`). It takes the focus and is what
assistive technology reads; the drawn ruler is `aria-hidden`.

| Key | Effect |
|---|---|
| ← or ↓ | one stop back |
| → or ↑ | one stop forward |
| Page Down / Page Up | five stops back / forward |
| Home / End | the first stop (Tarihsiz) / "Bugün" |

Every step is a preview (caption, handle and map thumbnail change at once); **220 ms** after
the last key the final commit runs, so holding a key down does not load every sheet on the
way. Changes made by assistive technology arrive as `input` events and are treated the same.

- `aria-label="Zaman cetveli"`, `aria-orientation="horizontal"`.
- `aria-valuetext`, updated on every change:
  - `Bugün, uydu görüntüsü`
  - `1940, Harita`
  - `1928, Plan: Jansen Angora bölgeleme, 5 görüntüden 3.` (one sheet of a year with several)
  - `Tarihsiz, Harita: Resimli Ankara`
  - `yaklaşık 1930, Plan: Umumi İnşaat Planı` (approximate year)
  - **[R2]** `1939, 5 hava fotoğrafı birlikte.` · `1934, harita ve hava fotoğrafı birlikte.`
    (a year shown together)
  Pattern for one sheet: `{yıl}, {tür}[: {ad}][, {N} görüntüden {k}.]`. **[R2]** Pattern for
  a year together: `{yıl}, {bileşim} birlikte.`, where the composition is the caption's second
  line in lower case (section 8.1). The year is the one the caption prints, except that a
  leading "~" is spoken as "yaklaşık " (a screen reader would say "tilde" or nothing).
  **[R2]** No spoken text carries a source or a size.
- Focus mark: the three-ring `--odak` drawn around the handle, only when the focus came from
  the keyboard (not after a mouse or touch drag).
- The document title follows: `1940 · Harita — Harita Ankara`; **[R2]** for a year together
  `1939 · 5 hava fotoğrafı — Harita Ankara`; at "Bugün" `Harita Ankara`.

### 5.6 Loading

The thumbnail is the first answer, so there is no spinner on the ruler. While sharp tiles
are on their way, a 2 px kiremit line runs along the top edge of the band; it appears only
if loading takes longer than 250 ms. The ruler stays fully usable while anything loads.

### 5.7 Years with several sheets

**[R2] This section is rewritten.**

- The pile on the scale shows how many there are.
- What a stop shows when the needle arrives (`viewFor(stop)` in `sade.js`), first match wins:
  1. the sheet the visitor picked for that stop earlier in this visit, alone;
  2. if the year is a "together" year (section 6.5): all its sheets, as a pile;
  3. otherwise one sheet: the one that covers most of the visible map (the larger sheet if
     several tie; the nearest one if none touches the view). This is round 1's rule.
- The caption gains a chip and the whole caption becomes a button:
  - one sheet shown: **"3/5 ⌄"**, `aria-label` `1928, Jansen Angora bölgeleme. 5 görüntüden 3.
    Başka görüntü seç`;
  - the year together: **"Hepsi ⌄"**, `aria-label` `1939, 5 hava fotoğrafı birlikte
    gösteriliyor. Görüntü seç`.
- The button opens the **chooser** card (section 8.3). In a "together" year its first row is
  "Hepsi birlikte"; the other rows are the sheets. Picking a sheet shows it alone, fills only
  its mark in the pile, and is remembered for the visit; picking "Hepsi birlikte" forgets that
  pick and brings the pile back. The ruler stays usable while the chooser is open; the card
  follows the ruler and closes on a year with one sheet.
- A pick is per stop: leaving 1939 with "Ulus" alone and coming back shows "Ulus" alone.

## 6. The sheet on the map (`harita.js`)

### 6.1 Two steps: small picture, then sharp tiles

**[R2]** Wherever this section says "the sheet", a year shown together means every sheet of
its pile: `preview` and `commit` take a list, lowest sheet first, and do the same thing for
each entry.

1. **Preview** (`preview(sheets)`, on every change of stop): the sheet's thumbnail is put on
   the map as one image stretched over the sheet's bounds. It needs no network at that
   moment, so it appears in the same frame at any zoom. A **frame** is drawn around the
   sheet's bounds (1.75 px kiremit on a 4 px paper casing) and held while dragging. **[R2]** A
   year together gets all its thumbnails in that same frame, one outline per sheet. **[R3]**
   No rings while the ruler is dragged: they jumped about and nobody knew what they were.
2. **Commit** (`commit(sheets, {camera})`): the full-resolution raster source is added under
   the frame at opacity 0 and fades to the chosen opacity over 260 ms as tiles arrive; the
   sheet that was there fades out and is removed; when the new source reports loaded, the
   thumbnail underneath is dropped. The frame fades away 1.8 s after the commit. **[R2]** In
   a year together each sheet goes through these steps on its own (its thumbnail is dropped
   when its own tiles are in); a sheet that is already on the map keeps its tiles when the
   visitor switches between "Hepsi birlikte" and that sheet alone. In the style the pile is
   kept in order, for each sheet its thumbnail and then its tiles, largest sheet lowest. **[R3]**
   **Rings.** Once the map is at rest, every sheet on it that is smaller than 44 px on screen
   (after zooming out, or beside larger ones) is marked by a kiremit ring; rings closer than
   44 px merge into one. A ring is a button, "Görüntüye yaklaş" ("2 görüntüye yaklaş" when
   merged): pressing it fits the map to its sheets, and it disappears on the way.

Only the current sheets (and the ones fading out) are in the map style at any time.

**Thumbnails.** The prototype builds them in the browser: for each sheet it takes the deepest
zoom at which the sheet fits in a 2 × 2 block of tiles, fetches those (at most four) WebP
tiles, and crops them into a canvas. They are fetched four at a time, nearest stops first,
starting when the base map is idle or at the first touch of the ruler. **For production make
these files at build time** (one WebP per sheet, longest side about 512 px, with its corner
coordinates) so that the browser fetches 37 small files instead: see section 15.

### 6.2 The camera rule

"Choosing a year must never leave the visitor looking at an unchanged satellite image."

With `cover` = the share of the visible map that the sheet fills, and `shown` = the share of
the sheet that is on screen (the visible map excludes what lies under an open card or the
drawer):

- **Keep the camera** if `cover ≥ 0.35`, or if `shown ≥ 0.85` and `cover ≥ 0.18`.
- **Otherwise fit the sheet:** `fitBounds` with padding 72/72/64/72 px (top/right/bottom/left;
  68/16/48/16 px when the stage is narrower than 640 px or lower than 420 px), plus the
  insets of an open card or drawer, `maxZoom` 17.5, 900 ms (0 with reduced motion).

**[R2] For a year together** the same two lines are read like this:

- `cover` = the share of the visible map that lies under **any** of the sheets (their union);
- `shown` = the area of the sheets that is on screen, divided by the area of all the sheets;
- `box` = the share of the visible map taken by the box around all the sheets. For one sheet
  `box` equals `cover`.
- **Keep the camera** if `cover ≥ 0.35`, or if `shown ≥ 0.85` and `box ≥ 0.18`. (Three small
  photos that are all on screen and spread over a fifth of it need no move, although they
  cover little of it.)
- **Otherwise fit the box around all the sheets**, same padding and limits.

So a visitor who is zoomed in on Kızılay and moves the needle to 1939 keeps the camera: the
Kızılay photo fills the screen, and the caption says that there are three. A visitor who
arrives from far out gets all three framed.

When it is applied: on release of a drag, 220 ms after the last key, on a pick in the chooser
or the all-layers list, and on opening a link without a camera. Mid-drag (the 140 ms dwell)
the camera moves only if `shown = 0`. A link that carries a camera is opened exactly as sent.

After the visitor pans or zooms by hand: if `cover < 0.01` and `shown < 0.25`, the notice
"Bu görüntü ekranın dışında kaldı." with the button "Göster" appears; the button fits the
sheet. **[R2]** For a year together the text is "Görüntüler ekranın dışında kaldı." and the
button fits the box around all the sheets.

### 6.3 Loading and errors

- Loading state = TileJSON or first tiles of the committed sheet outstanding.
- Error = the TileJSON request fails, or tiles fail and none loads. Mapbox answers 404 for
  tiles that hold no part of a sheet (its transparent corners); **404 is not an error.**
- On error: the notice "Görüntü yüklenemedi." with the button "Yeniden dene" (retries the
  same sheet). The thumbnail, if it arrived, stays on the map. The ruler keeps working;
  moving to another stop clears the notice.
- **[R2] A year together has one status.** It is loading while any of its sheets is, and in
  error if any of them failed. The notice then reads "2 görüntü yüklenemedi." (some failed)
  or "Görüntüler yüklenemedi." (all failed). "Yeniden dene" asks again only for the sheets
  that failed; the ones that arrived stay as they are.

### 6.4 Base map and controls

Satellite style as today, flat (`pitch 0`, `bearing 0`), rotation and pitch gestures off,
`maxBounds` as today, MapLibre's own attribution control off (credits are drawn by the
design). Start view: the app's centre at zoom 12.4, zoom 11.4 when the stage is narrower than
640 px.

### 6.5 The sheets of one year, together

**[R2] New section.** Prototype: `mapui/design/grup.js` (pure geometry on the sheets' bounds,
no map and no network) and `viewFor` in `sade.js`.

**The rule in one sentence:** sheets of one year that show different ground are shown
together; sheets that show the same ground take turns.

**As a computation** (`pileOf(layers)` returns `{ sheets, together }`):

1. Every sheet of the stop needs bounds, and there must be at least two.
2. **Pile order:** sort by the area of the bounds, largest first. That is the drawing order:
   the smallest sheet ends up on top. (Equal areas keep catalog order.)
3. **Same ground:** two sheets show the same ground when at least **90 %** of the smaller one
   lies inside the larger one **and** that part is at least **5 %** of the larger one. One
   such pair anywhere in the year and the year takes turns.
4. **In sight:** in the pile, every sheet must keep at least **a third** of itself uncovered
   by the sheets above it. If one does not, the year takes turns.
5. Otherwise the year is shown together.
6. Only year stops are asked. "Tarihsiz" always takes turns.

Why these two numbers. A sheet that lies inside another is either a second drawing of the
same place or a small inset. Under a twentieth of its host it is an inset: an air photo of
one square inside a city map hides nothing worth mentioning and shows what the map cannot.
From a twentieth up it competes with its host for the same ground. Sheets that only overlap
at an edge (neither lies inside the other) each bring ground of their own, so they may lie
together as long as nobody is buried; that is what step 4 guards.

Today's catalog, computed (areas from the bounds; "inside" and "of host" for the pair that
decides):

| Stop | Sheets | Smaller inside larger | Share of the larger | Result |
|---|---|---|---|---|
| 1939 | Ulus, Yenişehir, Kızılay, Gar, Kale (each about 0,9 km across) | Yenişehir in Kızılay 60 %; the others apart or touching | — | **together** |
| 1936 | Orman Çiftliği 2,5 × 1,9 km; Kale 0,3 × 0,4 km | 0 % | — | **together** |
| 1934 | map 13 × 30 km; Kızılay photo 1,7 × 2,5 km | 100 % | 1 % | **together** (inset) |
| 1957 | plan 17 × 16 km; photo 0,3 × 0,4 km | 100 % | 0,05 % | **together** (inset) |
| 1937 | Jansen 1/10 000 22 × 19 km; Jansen 1/2 000 6 × 7 km | 100 % | 10 % | takes turns |
| 1928 | five Jansen plans, 11 to 62 km² | 93–100 % | 18–100 % | takes turns |
| 1924 | the same map twice | 97–100 % | 97–100 % | takes turns |
| 1960 | the same map twice | 100 % | 100 % | takes turns |
| Tarihsiz | the illustrated map | (not asked) | | alone |

1937 was the close call and was decided on the images, not on the number. Laid together, the
1/2 000 plan covers the centre of the 1/10 000 plan, which is where that plan has all its
drawing; and at the zoom where the big plan is read, the small one is a pale patch without
legible lines. Each of the two is a complete picture alone, and the pair is worse than either.
The threshold of 5 % sits between the insets (1 % and less) and this case (10 %) with room on
both sides. If the owner wants 1937 together after all, raising `INSET` above 0.10 does it,
and nothing else changes.

**What "together" means for each part of the interface**

| Part | Together | One sheet picked (and every "takes turns" year) |
|---|---|---|
| On the map | all sheets of the year, smallest on top | that sheet alone |
| Caption | year / composition / names; chip "Hepsi" | as round 1; chip "2/3" |
| Chooser | first row "Hepsi birlikte" is current | the sheet's row is current |
| Ruler pile | every mark filled | one mark filled |
| Opacity | one value for all sheets | one value |
| Compare | the whole pile left of the divider | the sheet left of the divider |
| Info | the list of sheets | the sheet's label |
| Camera | rule applied to the group (6.2) | rule applied to the sheet |
| Link | `#yil=1939` | `#katman=<id>` |
| Spoken value | `1939, 5 hava fotoğrafı birlikte.` | `1939, Hava fotoğrafı: Ulus, 5 görüntüden 1.` |
| Title | `1939 · 5 hava fotoğrafı — Harita Ankara` | `1939 · Ulus — Harita Ankara` |

**Where sheets of a pile overlap,** the upper one is what the visitor sees. With the opacity
below 100 the lower one shows faintly through it, because each sheet is drawn at the chosen
opacity. Today that concerns the photo inside the 1934 map (1 % of the map), the photo
inside the 1957 plan, and the strip where two 1939 photos overlap (the same ground twice).
It was looked at on all three at 50 % and left as it is: a correct cut-out would need the
pile drawn into its own canvas, which is not worth a second map.

## 7. States

| State | What the visitor sees |
|---|---|
| **Start ("Bugün")** | Satellite image. Caption: "Bugün" / "Uydu görüntüsü" / "Günümüz Ankara’sı". Needle on the ring at the right end, handle "Bugün". In place of the tools, the hint **"← Bir yıl seçin, eski Ankara’yı görün."**, followed from 640 px by "37 görüntü, en eskisi 1924." (year and count from the catalog; no range is claimed, some sheets have no date; the arrow is kiremit). |
| **Dragging** | Handle kiremit-koyu with a shadow, needle under the pointer. Caption and handle change stop by stop. Thumbnail and frame of the sheet on the map, no ring. After 140 ms on one stop the sharp tiles come in. |
| **Historical sheet** | Sheet on the map at the chosen opacity. **[R2]** Caption: year / name / type (for example "1937" / "Jansen 1/10k" / "Plan"); a sheet without a name of its own has two lines: "1940" / "Harita". The three tools replace the hint. |
| **Year with several sheets, one shown** | As above, plus the chip "3/5 ⌄" in the caption and one mark of the pile filled. |
| **[R2] Year shown together** | All sheets of the year on the map, smallest on top. Caption: "1939" / "5 hava fotoğrafı" / "Ulus · Yenişehir · Kızılay · Gar · Kale", chip "Hepsi ⌄". Every mark of the pile filled. A ring on each sheet smaller than 44 px. |
| **Undated** | Caption year "Tarihsiz", handle "Tarihsiz", needle on the "?" pile, no chooser while it holds a single sheet (with more: "Tarihi bilinmeyen 4 görüntü"). |
| **Loading (slow)** | Thumbnail on the map, progress line on the band's top edge after 250 ms. |
| **Load error** | Notice chip: "Görüntü yüklenemedi." [Yeniden dene]. **[R2]** Year together: "2 görüntü yüklenemedi." or "Görüntüler yüklenemedi.". |
| **Sheet off screen** | Notice chip: "Bu görüntü ekranın dışında kaldı." [Göster]. **[R2]** Year together: "Görüntüler ekranın dışında kaldı.". |
| **Compare** | Vertical divider with a round knob at 34 % of the stage height; tags beside the knob: the year on the left, "Bugün" on the right. Left of the line the sheet (**[R2]** or the year's pile), right of it today. The tool "Karşılaştır" is pressed (ink). |
| **Opacity card** | Card "Görünürlük" with the value "%70" and a slider between "Bugün" and the year. The tool is pressed; when closed with a value below 100 its icon stays kiremit-koyu. |
| **Info card** | **[R2]** Card titled with the sheet's title; one line "Plan · 1937"; notes; button "Tamamını göster". Year together: titled "1939 · 5 hava fotoğrafı"; one row per sheet; notes; "Tamamını göster". |
| **Chooser card** | Card "1928 yılından 5 görüntü" with one row per sheet and the link "Tüm katmanlar". **[R2]** In a "together" year the first row is "Hepsi birlikte". |
| **[R2] Card open over the logo** | The logo stays where it is and is covered by the card. The "©" button and the notice chip step aside as in round 1. |
| **All layers** | Phones: a sheet over the whole map, band still there. From 768 px: a drawer on the left (340 px; 380 px from 1024 px); the plate and the dock shift right of it. |
| **Menu** | Panel under the plate with five rows (four where the zoom buttons are on the map). |
| **Search** | The plate turns into a search field with up to eight results. |
| **Credits open** | Panel above the "©" button with the five credit links. |
| **About** | Modal dialog "Harita Ankara nedir?". |
| **Toast** | One line at the top centre of the stage for 2.6 s. |
| **Keyboard focus** | Three-ring focus mark on the focused control; on the ruler it is drawn around the handle. |
| **Reduced motion** | Same states, no movement: fades and camera moves are instant. |

## 8. Components

### 8.1 Caption (künye) — band, left

**[R2] Lines 2 and 3 and the chip are rewritten; the extent is gone.**

- Line 1: the year, large (`--y-yil`, 500, tabular figures): "1940", "~1928", "~1960",
  "Tarihsiz", "Bugün". For a year together: the stop's label ("1939").
- Line 2:
  - one sheet: its own name; if it has none, its type ("Harita", "Plan", "Hava fotoğrafı");
  - a year together: what it is made of, from `groupText(sheets)`: one type → count and type
    in lower case, "5 hava fotoğrafı", "2 plan"; several types → the types in catalog order
    (map, plan, photo), a count only where it is above one, joined with ", " and a final
    " ve ", first letter capital: "Harita ve hava fotoğrafı", "Plan ve hava fotoğrafı",
    "Harita ve 3 hava fotoğrafı".
- Line 3 (from 768 px, not in short landscape):
  - one sheet: its type, only when line 2 is a name; otherwise the line is empty and the
    caption has two lines;
  - a year together: the names of its sheets in catalog order (a sheet without a name is
    called by its type), joined with " · ": "Ulus · Yenişehir · Kızılay · Gar · Kale", "Harita · Kızılay",
    "Uybadin - Yücel · Hava fotoğrafı".
- No source and no size anywhere in the caption.
- Chip (12 px, 600, 1 px ink border) only on stops with several sheets: **"k/N ⌄"** while one
  sheet is shown, **"Hepsi ⌄"** while the year is shown together. The whole caption is then a
  `<button aria-haspopup aria-expanded aria-controls>` (labels in 5.7); otherwise it is plain
  text. The chip inverts (ink) on hover and while the chooser is open.
- Names are single-line with an ellipsis. The section has `aria-label="Ekrandaki görüntü"`.

### 8.2 Tools — band, right

One bordered group of three buttons, 44 px high, each with an icon; from 768 px also its name
(not in short landscape). Hidden at "Bugün".

| Button | Kind | Does |
|---|---|---|
| **Karşılaştır** (`title` "Bugünle karşılaştır") | toggle, `aria-pressed` | turns the divider on or off |
| **Görünürlük** | opens a card, `aria-expanded` | opacity card |
| **Bilgi** (`title` "Bu görüntü hakkında") | opens a card, `aria-expanded` | info card |

Pressed or open = ink background, paper text.

### 8.3 Chooser card

- Title: `{yıl} yılından {N} görüntü` or `Tarihi bilinmeyen {N} görüntü`. Close button
  (`aria-label="Kapat"`).
- **[R2]** In a "together" year the first row is **"Hepsi birlikte"**, with the composition
  below it ("5 hava fotoğrafı", the caption's second line). It is the current row while the
  year is shown together. Years that take turns and "Tarihsiz" do not have this row.
- One row per sheet (min. 52 px): name (or type) and, **[R2]** only under a name, the type.
  No size. The current row has a white ground, a 4 px kiremit bar on its left edge, heavier
  name and `aria-current="true"`. **[R2]** Exactly one row is current at any time: either
  "Hepsi birlikte" or one sheet.
- **[R2]** It stays a list to pick one from. Picking a sheet shows that sheet alone; picking
  "Hepsi birlikte" shows the pile again. There are no checkboxes, no switches and no way to
  show two of three.
- Foot: the link-button "Tüm katmanlar" (opens the all-layers list).
- Opens above the caption, at the left, **[R2]** over the Mapbox logo. Focus goes to the
  current row, which is scrolled to the middle. Picking a row keeps the card open and the
  focus on the row that is now current.

### 8.4 Opacity card

Title "Görünürlük", value as `%70` in an `<output>`, a native range (10–100, step 5) between
the end labels "Bugün" (left) and the year (right). `aria-valuetext="Yüzde 70"`. The map
follows the slider without a fade. The value is kept when the visitor moves along the ruler.
**[R2]** A year together has this one value too: every sheet of the pile is drawn at it. There
is no opacity per sheet (see the end of 6.5 for what that means where sheets overlap).
**[R3]** Below the slider stands the row "Başka yıl ekle"; with several years the card has one row
per year (see Revision 3).

### 8.5 Info card

**[R2] Rewritten. The table (Tür, Tarih, Kapsam, Kaynak) is gone.**

One sheet:

- Title: the sheet's title from `getLayerPresentation` ("1940 · Harita").
- One line, 15 px, weight 500, with what the title does not say yet: "Hava fotoğrafı" under
  "1939 · Ulus", "Yaklaşık 1928", "Harita · tarihi bilinmiyor". No line when the title says it
  all ("2018 · Hava fotoğrafı").
- Notes (13 px, ink-2): for plans the app's `PLAN_NOTE` ("Bu bir imar planıdır: önerilen
  düzenlemeyi gösterir, gerçekleşmiş kent dokusunu değil."), then always "Eski haritalar elle
  hizalandığı için günümüzle aralarında birkaç metre veya daha fazla fark olabilir."
- Button: **Tamamını göster** (fits the sheet).

A year together:

- Title: `{yıl} · {bileşim}` ("1939 · 5 hava fotoğrafı", "1934 · Harita ve hava fotoğrafı").
- One row per sheet (min. 44 px, hairline below): name (or type), under a name the type.
- Notes: "Bu yılın görüntüleri birlikte gösteriliyor. Üst üste geldikleri yerde küçük olan
  üstte durur.", then `PLAN_NOTE` if any of the sheets is a plan, then the alignment note.
- Button: **Tamamını göster** (fits the box around all the sheets).

Both: no source, no size, no link to the original scan (owner's decision). Stays open and follows the ruler; closes at "Bugün".

### 8.6 Compare

- A second, non-interactive map exactly over the first, holding only the historical sheet
  (**[R2]** or the pile of a year together, in the same order), clipped with `clip-path: inset(0 calc(100% − var(--ayrac)) 0 0)`; its camera is copied from
  the main map on every `move`. The main map shows today.
- Divider: 3 px paper line with a 1 px ink edge; knob 44 px, round, at 34 % of the stage
  height (clear of the plate and the dock).
- Knob: `role="slider"`, `aria-label="Karşılaştırma çizgisi"`, `aria-valuetext="Geçmiş yüzde
  50, bugün yüzde 50"`. Drag with pointer capture; ← → ↑ ↓ move 2 %, with Shift 10 %; Home
  and End go to the ends. Range 5–95 %, and never closer than 30 px to an edge.
  Within that it stops at the left and right end of the sheets on the map (the outer ends of
  a year together): beyond them there is nothing to compare. It moves along when the map is
  panned or zoomed, and returns to where the visitor left it when there is room again. If it
  would start beside the sheets, it starts in the middle of what is seen of them.
- Tags beside the knob: the year (left), "Bugün" (right). A tag with less than 8 px of room
  is hidden.
- The ruler keeps working: the sheet under the left half changes with the needle.
- **[R2] The divider and an open surface keep out of each other's way.** Turning compare on
  still closes whatever is open, but a card can be opened afterwards (compare a year, then
  pick one of its sheets). Then:
  - a card (chooser, opacity, info) whose width takes in the knob (knob centre ± 30 px) stays
    **below the knob**: its height is limited to `max(150px, 66cqh − 90px − notice room)` on
    phones, where the card is as wide as the map and the "©" button rides on top of it, and
    to `max(140px, 66cqh − 42px)` from 640 px. The content scrolls inside as always;
  - a tag that an open surface would touch (8 px) is hidden, like a tag without room. Typical
    case: phone held sideways, divider in the middle, chooser open at the left; the year tag
    steps aside, "Bugün" stays;
  - both are worked out again when a surface opens, closes or is redrawn, when the divider
    moves and on resize (`placeDividerTags` in `sade.js`).

### 8.7 Title plate, menu, search

- **Plate:** one tag with two buttons: menu icon + "HARİTA ANKARA" (opens the menu,
  `aria-haspopup`, `aria-expanded`) and a magnifier (`aria-label="Yer ara"`).
- **Menu** (`<nav aria-label="Menü">`, 280 px, rows 48 px):
  1. "Tüm katmanlar" with the count ("37") at the right
  2. "Bugünün yer adları" — `role="switch"`, `aria-checked`
  3. "Konumuma git"
  4. "Yakınlık" with the buttons "Uzaklaştır" and "Yakınlaştır" — only where the zoom buttons
     are not on the map
  5. "Hakkında"
  In short landscape the rows are laid out in two columns.
- **Search:** the plate is replaced by a field (max. 380 px) with the placeholder "Mahalle,
  semt, cadde…", `aria-label="Yer ara"` and a close button (`aria-label="Aramayı kapat"`).
  Up to eight results (name, and below it the context from `placeContext`), 48 px rows, in a
  `role="listbox"` named "Arama sonuçları". ↓ ↑ move through the results
  (`aria-activedescendant`), Enter goes to the marked or first one, Esc closes. Status line:
  "Yükleniyor…", "Sokaklar aranıyor…", "Sonuç bulunamadı.", "Yer listesi yüklenemedi.",
  "Sonuç bulunamadı. Sokak listesi yüklenemedi.". Districts, quarters and landmarks are
  searchable first; the longer list of streets joins as soon as it has loaded. Choosing a place closes the
  field, flies there and sets a pin with the place's name on a paper tag. A small × in the tag
  (`aria-label="İşareti kaldır"`) takes the pin away again. Uses the app's
  `loadCorePlaces`, `loadStreetPlaces`, `preparePlaces`, `searchPrepared`, `zoomForPlace`.
- **Zoom buttons** (where shown): one tag, "+" over "−", `aria-label` "Yakınlaştır" /
  "Uzaklaştır".
- **Share button** (always on the map, owner's wish): its own tag in the top right corner, 8 px
  under the zoom buttons, alone in the corner where those are not shown. Icon: three
  connected dots, no text; `aria-label` and `title` "Bu görünümü paylaş". On touch devices it
  opens the system's share sheet, elsewhere it copies the link and says "Bağlantı kopyalandı.".
  On phones it steps aside while the search field or the list of all layers is open. From
  768 px the cards on the right stop below it.

### 8.8 All layers

- Head: "Tüm katmanlar", the count `{N} görüntü`, close button.
- Filter (`role="group"`, `aria-label="Görüntü türü"`, buttons with `aria-pressed`):
  **Tümü · Haritalar · Planlar · Fotoğraflar**. The pressed one has a 3 px kiremit underline.
- List by year, then the divider "TARİHSİZ" (written "Tarihsiz", set in capitals by CSS) and
  the undated sheets. Row: year column (17 px, 500; "—" for undated), name or type, and
  **[R2]** under a name the type. No size. Current row as in the chooser, scrolled to the
  middle on opening. **[R2]** While a year is shown together, each of its sheets is marked as
  current (the list shows what lies on the map) and the first of them is scrolled into view.
- Picking a row shows that sheet **[R2]** alone (it counts as a pick for its year) and moves
  the needle. There is no "together" row in this list: together is reached on the ruler or
  in the chooser. Below 768 px the list then closes;
  from 768 px it stays open so the visitor can step through sheets, and the camera fits
  sheets into the part of the map that is not under the drawer.

### 8.9 Notice chip, toast, credits, About

- **Notice chip:** paper tag with a 4 px kiremit stripe on its left: text (`role="status"`)
  and one button. Texts in section 6. It wraps to two lines on narrow phones. It stands above
  the logo; **[R2]** when a card opens it stands above the card on phones and beside the
  chooser from 640 px, as in round 1, while the logo stays below.
- **Toast** (`role="status"`, 2.6 s): "Bağlantı kopyalandı." · "Bağlantı kopyalanamadı." ·
  "Konum alınamadı." · "Konumunuz haritanın kapsadığı alanın dışında." · "Yer adları
  yüklenemedi."
- **Credits:** the Mapbox logo (bottom left, 44 px target) and, bottom right, the "©"
  button (`aria-label="Kaynaklar"`, `aria-expanded`) that opens a panel of links. From 1024 px
  with a mouse the links stand beside the button in full for the first 5 seconds or until the first press on the map, then fold into the panel
  (never under the pointer or the focus). Mapbox and OpenStreetMap require these links, so
  they may fold but never go. **[R2] The logo keeps its place.** It never moves up. A card that opens where it
  stands (every card on phones; the chooser from 640 px) is drawn over it, and while it is
  covered it is `inert` (no focus, not read out). The opacity and info cards from 640 px open
  at the right and do not reach it. The all-layers drawer narrows the map from the left, so
  the logo stands at the bottom left of the map that is left: it moves sideways with that
  edge, never up, and never lies under the drawer. Links, in this order: "© Mapbox" · "© OpenStreetMap" · "© Maxar" ·
  "Haritayı düzelt" · "İbrahim SARIÇİÇEK".
- **About:** `<dialog>` opened with `showModal()`, title "Harita Ankara nedir?", the owner's
  text as in the prototype, a line of credits ("Yer adları: © OpenStreetMap katkıcıları,
  ODbL. Yazı tipi: Jost, SIL Open Font License."), and the links "E-posta", "LinkedIn",
  "GitHub". Esc, the close button and a click on the backdrop close it; focus returns to the
  menu button.
- **My location:** a dot marker with `aria-label="Konumunuz"`; the map flies to it at zoom 15.

## 9. Surfaces and focus

Surfaces: menu, search, chooser, opacity, info, all layers, credits. **Only one is open at a
time;** opening one closes the other.

- Opening moves the focus into the surface: the search input, the opacity slider, the
  current row of a list, otherwise the first control.
- Esc closes the open surface and returns the focus to the control that opened it.
- A press outside closes it, with two exceptions: the all-layers list closes only by its
  button or Esc, and the info and chooser cards stay open while the visitor uses the band,
  so the ruler can be moved with the card open.
- Cards rise from the band: chooser at the left (above the caption), opacity and info at the
  right (above the tools). On phones they are as wide as the stage. Their height is limited
  to the room between the plate and the band (`100cqh − 132px`, minus 52 px more while the
  notice chip is showing); the content scrolls inside. **[R2]** While comparing, a card under
  the divider's knob is lower still (8.6).
- **[R2] Cards and the logo.** A card is drawn over the Mapbox logo; the logo does not move.
  In the prototype the logo normally sits in the dock's layout (so the notice chip can stand
  on it); the moment a card opens on its side it is taken out of the layout and pinned to
  the same spot (`position: absolute`, `grid-area: auto`, one level below the card), and it
  is put back when the card closes. Its box must not move by a pixel between the two; the
  function checks measure that at all ten sizes. Any way of building this is fine as long as
  that holds.
- The part of the map under an open card or the drawer is reported to the map
  (`setInsets`), so "in view" and "fit" mean the part the visitor can see.

## 10. Breakpoints

| Query | Changes |
|---|---|
| base (from 320 px) | Two-row band: caption and tools above, ruler below at full width. Tools show icons only. Cards as wide as the stage. All layers covers the map. "©" button. Zoom in the menu. |
| `min-width: 400px` | Caption year 30 px; hint may be 230 px wide. |
| `min-width: 640px` | Edge margin 16 px. Cards 360 px wide (opacity 320 px), docked left or right. The hint shows its second sentence. |
| `min-width: 768px` | Tools show their names. Caption gets its third line and a 34 px year. Ruler 68 px high. All layers becomes a 340 px drawer on the left. |
| `min-width: 768px and min-height: 481px` | Zoom buttons on the map (top right); the zoom row leaves the menu. |
| `min-width: 1024px` | Drawer 380 px. |
| `min-width: 1024px and min-height: 481px and hover: hover and pointer: fine` | The credits are printed in full as a strip; no "©" button. |
| `min-width: 1200px` | **One-row band:** caption `clamp(300px, 26vw, 400px)` · ruler · tools 304 px; band side padding 24 px. |
| `max-height: 480px and min-width: 640px` (phone held sideways) | One-row band with a 216 px caption and 134 px tools (icons only), ruler 60 px high, caption without its third line, two-column menu, 340 px drawer, hint without its second sentence. |

Measured in the prototype (band height includes its 2 px top border; the ruler width is the
whole track; the gap is the tightest distance between two neighbouring stops):

| Size | Band | Share of height | Rows | Ruler | Tightest gap | Year labels printed |
|---|---|---|---|---|---|---|
| 320 × 568 | 126 px | 22% | 2 | 296 px | 9.9 px | 5 |
| 375 × 667 | 126 px | 19% | 2 | 351 px | 12.2 px | 5 |
| 390 × 844 | 126 px | 15% | 2 | 366 px | 12.8 px | 6 |
| 430 × 932 | 129 px | 14% | 2 | 406 px | 14.4 px | 6 |
| 768 × 1024 | 130 px | 13% | 2 | 736 px | 20.7 px | 12 |
| 1024 × 768 | 130 px | 17% | 2 | 992 px | 28.0 px | 15 |
| 844 × 390 | 71 px | 18% | 1 | 430 px | 15.1 px | 8 |
| 1366 × 768 | 86 px | 11% | 1 | 611 px | 19.1 px | 10 |
| 1440 × 900 | 86 px | 10% | 1 | 666 px | 19.9 px | 11 |
| 1920 × 1080 | 86 px | 8% | 1 | 1120 px | 28.0 px | 16 |

On the narrowest phone the stops are 10 px apart, far below a 44 px target. That is by
design: the ruler is one control, 60–68 px high, that is dragged, not 23 small buttons; a tap
lands on the nearest stop and the arrow keys or a short drag correct by one.

## 11. What was removed, and where each function went

| In the app today | In this design |
|---|---|
| "Yıllar" button and its separate year panel | **Removed.** The ruler in the band is always there. |
| Permanent side panel with layer cards | **Removed.** One sheet at a time (**[R2]** or one year's sheets); its caption is in the band; the full list is "Tüm katmanlar" in the menu. |
| Active-layers list, per-layer opacity, layer order | **Removed.** One opacity control in the tools. **[R2]** A year shown together needs none of the three: what is on the map is the year, the order is "smaller on top", the opacity is one. |
| Permanent search bar | A magnifier on the title plate; the plate becomes the field. |
| Stack of about ten map buttons | **Removed.** Zoom: two buttons top right on larger screens, a menu row elsewhere (plus pinch, double tap, wheel). Locate, share, labels, About: menu rows. Compare, opacity, info: the three tools in the band, only while a sheet is shown. |
| View-mode switch (side by side / swipe) | One compare mode: the divider. |
| Legend bar | **Removed.** The caption names the type; the list has a type filter. |
| Welcome panel | **Removed.** One hint line in the band at "Bugün"; the project text is under "Hakkında". |
| Tilted, rotated start view; compass; rotation | **Removed.** Flat, north up. |
| Scale bar | **Removed.** **[R2]** Nothing replaces it: the owner asked for the sizes in km to go as well. |
| **[R2]** Source line ("Mapbox · hesap.tileset") and size ("7,5 × 8,2 km") of a sheet | **Removed** from caption, lists, info card and spoken texts. |
| Extent glyphs / coverage hints per layer | **Removed.** Replaced by the camera rule, the sheet frame and the off-screen notice. |
| MapLibre attribution control | Logo bottom left; "©" button or strip bottom right. |
| Layer status messages in cards | One notice chip above the logo. |

Everything the brief lists as "must stay possible" is reachable: compare (tool), opacity
(tool), pick among the sheets of a year or see them together (caption chip), browse all layers (menu, or the link
in the chooser), search (plate), share a link (menu), locate me (menu), zoom (buttons or
menu, and gestures), today's labels (menu switch), read about a layer (tool), About (menu), load error with retry (notice chip).

## 12. Accessibility

- Mouse, touch and keyboard reach every function. Tab order: plate, map, zoom buttons, share button, dock,
  then the band (caption button, ruler, tools).
- Every control is at least 44 × 44 px, including the logo, "©", the links in the credits
  panel, filter buttons and list rows.
- Text contrast is at least 4.5:1 everywhere (section 4); no text lies directly on imagery.
- Focus is always visible (three-ring mark) and never hidden under another element.
- The ruler is a native range with a spoken value; the divider knob is an ARIA slider; the
  labels row is a switch; the opacity slider is a native range; lists mark the current row
  with `aria-current`; cards are labelled by their titles; the notice chip, the search status
  and the toast are `role="status"`.
- `lang="tr"`; `prefers-reduced-motion` and forced colours are honoured.
- No interface element overlaps another at any of the ten required sizes (section 16).
  **[R2]** One exception, asked for by the owner: the Mapbox logo under an open card. It is
  `inert` while covered, so nothing that cannot be seen can be focused or read out.
- **[R2]** A year shown together is announced as one thing ("1939, 5 hava fotoğrafı
  birlikte."); the chooser is still a list with one current row; no text, visible or spoken,
  carries a source or a size.

## 13. Link format

The address hash carries the state and is rewritten (debounced 250 ms, `replaceState`) on
every change: `#katman=<id>&opak=70&kiyas=40&ad=1&k=<lng>,<lat>,<zoom>`, **[R2]** or
`#yil=1939&…` for a year shown together.

| Key | Meaning |
|---|---|
| `katman` | id of the one sheet shown. **[R2]** Opening such a link shows that sheet alone, also in a "together" year, and counts as the visitor's pick for that year. Round-1 links therefore show exactly what they showed. |
| `yil` | a stop key ("1939", "tarihsiz"), used when `katman` is absent. **[R2]** Now also written: it is the address of a year shown together. Read, it opens the stop the way the ruler does (5.7): together where the year is a "together" year, otherwise the best sheet for the camera. |
| `opak` | opacity 10–100, written when not 100 |
| `kiyas` | divider position 5–95, present when compare is on |
| `ad=1` | today's labels on |
| `k` | camera: lng, lat (5 decimals), zoom (2 decimals) |

The share button (8.7) shares the current address. The app already has its own link format;
**keep the app's format if they differ** and map these fields onto it. In the app one sheet is
`l=<short name>`: its year, and one word where the year has several (`1940`, `1939-kizilay`),
listed in `baglantiAdi.js`. A short name in use is never changed; links with the long catalog
ids keep opening. **[R2]** Whatever the
format, it must tell "this year together" from "this one sheet": never write a list of layer
ids for a group, because the group is defined by the catalog and a link must keep working when
a sheet is added to that year. Neither key appears at "Bugün". The prototype also
understands `ac=<surface>` and `hata=<id|hepsi>` for screenshots and error tests only.

## 14. Build breakdown

**Intricate** parts need care with timing, geometry or two things kept in step; give them to
the stronger model. **Straightforward** parts are markup, styles and simple state.
**[R2]** in the last column means the part changes in revision 2; what exactly changes is in
14.1.

| # | Part | Level | Why / what to watch |
|---|---|---|---|
| 1 | **Time ruler** (`cetvel.js`): spacing, drawing, label choice, pointer drag, snapping, dwell, keyboard, native range, focus mark | **Intricate** | Geometry and timing in one piece. The prototype file is framework-free and can be carried over almost as it is (wrap it in a component, keep the callbacks). Watch: layout after font load, clamped handle, labels hidden under the handle, 140 ms / 220 ms timers, pointer capture and `pointercancel`. **[R2]** small change. |
| 2 | **Sheet stage** (`harita.js`, class `Yigin`): thumbnail first, sharp tiles after, cross-fade, removal of the old sheet, loading and error status, 404 corner tiles, retry, opacity without fade | **Intricate** | Race conditions: a fast drag starts and abandons many sheets; every async step checks a token. Only the current sheets and the ones fading out may be in the style. **[R2]** now holds a pile of sheets. |
| 3 | **Camera rule** with insets, frame and locator ring, off-screen notice | **Intricate** | The thresholds in 6.2 were tuned on real sheets from 0.2 km to 34 km; keep them. Programmatic moves must not raise the off-screen notice. **[R2]** applied to a group. |
| 4 | **Compare**: second map, clip, camera sync, sheet moved between the two maps, divider slider with keyboard, tag hiding | **Intricate** | Lazy creation of the second map; the status must come from the map that holds the sheet; labels must be drawn on both. **[R2]** pile in the second map; divider and open card. |
| 5 | **Dock and surfaces**: one surface at a time, focus in and back, outside press rules, card heights by container units, drawer shifting the plate and dock, the notice chip making room | **Intricate** | This is what keeps the ten sizes free of overlaps. Re-run the overlap check after any change here. **[R2]** the logo is pinned and covered. |
| 6 | **Thumbnail build script** (one WebP per sheet plus corner coordinates, from the TileJSON) | Straightforward | Same maths as `thumbGrid`/`loadThumb` in `harita.js`, run in Node at build time. |
| 7 | Tokens, base styles, font files and `@font-face` | Straightforward | Copy from `sade.css`. |
| 8 | Caption | Straightforward | Text rules in 8.1; button only when the stop has several sheets. **[R2]** |
| 9 | Tools group | Straightforward | Three buttons, shown or hidden by state. |
| 10 | Chooser card | Straightforward | List + remembered pick. **[R2]** |
| 11 | Opacity card | Straightforward | Native range; reuse the look from `sade.css`. |
| 12 | Info card | Straightforward | Data from the catalog and `getLayerPresentation`. **[R2]** |
| 13 | All-layers list with type filter | Straightforward | Sheet on phones, drawer from 768 px. **[R2]** |
| 14 | Title plate and menu | Straightforward | Switch, toasts; reuse the app's share and locate code. |
| 15 | Search field | Straightforward | The app's search service does the work; listbox keyboard pattern. |
| 16 | Credits (logo, "©" button, strip) | Straightforward | Mind the media query with `pointer: fine`. **[R2]** with part 5. |
| 17 | Notice chip and toast | Straightforward | **[R2]** plural texts. |
| 18 | About dialog | Straightforward | Native `<dialog>`; text from the existing About page. |
| 19 | Link format (read and write) | Straightforward | Map onto the app's existing format. **[R2]** |
| 20 | Removing the replaced components and their tests | Straightforward | Section 11 lists them. |
| 21 | **[R2] Year groups** (`grup.js` and `viewFor` in `sade.js`): the rule, the pile order, what a stop shows | Straightforward, but everything else in 14.1 hangs on it | Two pure functions. Test `pileOf` against the table in 6.5 (all nine stops with several sheets) and `viewFor` against the three cases in 5.7. Build it first. |

Suggested order for a fresh build: 7 → 1 → 21 → 2 → 3 → 8, 9 → 5 → 10–13 → 4 → 14–19 → 6 → 20.

### 14.1 Revision 2: what changes in which part

For a build that already follows round 1. Do **A** and **B** first: they are small, do not
touch the map and can ship alone. **C** is one piece of work; inside it, 21 → 2 → 3 → the
rest.

**A. Fewer details (request 1)**: all Straightforward.

| Part | Change | Prototype |
|---|---|---|
| 8 Caption | Line 3 is the type alone, and only under a name; no extent. A sheet without a name has two lines. | `renderBand` |
| 10 Chooser, 13 All layers | Row: name, and under a name the type. No extent. | `layerRow` |
| 12 Info card | The `<dl>` is replaced by one line with what the title does not say yet (the type, "Yaklaşık 1928", "Tarihi bilinmiyor"), or none; "Kapsam" and "Kaynak" are gone; notes and the two actions stay. | `renderBilgi`, `.bilgi__kunye` |
| 1, 8 Spoken texts | Nothing to remove (they never carried a size), but add a test that no visible or spoken text matches `km`, ` m`-sizes or `Mapbox ·`. | — |
| — | Delete the helpers that formatted the extent and the source (`sizeKm`, `extentText` in round 1's `sade.js`) and their tests. | — |

**B. The logo keeps its place (request 2)**: Intricate only because it is part 5.

| Part | Change | Prototype |
|---|---|---|
| 5 Dock, 16 Credits | A card that opens on the logo's side covers the logo instead of pushing it up. The logo's box is identical with and without the card. Phones: every card. From 640 px: the chooser only. The drawer still shifts it sideways. | `sade.css`: "The logo keeps its place" |
| 5 Dock | While covered the logo is `inert`. | `updateInsets` |
| Tests | Overlap check: allow exactly `logo × open card`. New check: logo box unchanged when each card opens, at the ten sizes. | `/tmp/sade-design/overlap.cjs`, `func.cjs` |

**C. A year together (request 3)**

| Part | Level | Change | Prototype |
|---|---|---|---|
| 21 Year groups | Straightforward | New: `pileOf(layers) → { sheets, together }`, `sameGround`, `coveredShare`, `unionBounds`; every year stop gets `pile` and `together` at start. `viewFor(stop)`: picked sheet alone → pile → best sheet. | `grup.js`; `STOPS`, `viewFor`, `enter` in `sade.js` |
| State | Straightforward | `layer` (one) becomes `sheets` (list, lowest first) + `layer` (set only when exactly one is shown) + `together`. Everything that asked "is there a layer" asks "are there sheets". `picks` unchanged; "Hepsi birlikte" deletes the stop's pick. | `S`, `selectLayer`, `selectTogether` |
| 2 Sheet stage | **Intricate** | `Yigin` holds a list: `current[]`, per-sheet state of the sharp raster (`full: Map`), a set of thumbnails. `show(sheets)` drops what is not wanted and keeps what is (switching between the pile and one of its sheets must not reload that sheet). `commit(sheets)` adds only the missing ones. `arrange()` keeps the style in pile order. One status for the pile (`report`), `retry` only for the failed ones, `setOpacity` on every sheet, `frame(sheets)` with one outline per sheet. The token rule from round 1 still guards every await. | `harita.js`, class `Yigin` |
| 3 Camera rule | **Intricate** | `coverage(sheets) → { cover, shown, box }` (6.2), `needsFit`, `fit` on the box around all sheets, several rings that merge when closer than 44 px, shown only at rest, each a button that fits its sheets. | `coverage`, `needsFit`, `fit`, `placeRings` |
| 4 Compare | **Intricate** | The second map gets the same list. New: `placeDividerTags` limits a card under the knob and hides a tag an open surface would touch (8.6). | `setCompare`, `placeDividerTags`, `.sahne.ayrac-altta` |
| 1 Time ruler | Straightforward | `setPick(stop, ordinals[])`: several marks of a pile can be filled. | `cetvel.js` |
| 8 Caption | Straightforward | Together: composition, names, chip "Hepsi", button label (8.1, 5.7). | `groupText`, `groupNames`, `renderBand` |
| 10 Chooser | Straightforward | First row "Hepsi birlikte" in "together" years; exactly one current row. | `renderSecici` |
| 12 Info card | Straightforward | Second layout for a year together (8.5). | `renderBilgi`, `.bilgi__liste` |
| 13 All layers | Straightforward | Every sheet on the map is marked current; picking a row shows it alone. | `markTumu`, `scrollTumu` |
| 17 Notice chip | Straightforward | Plural texts (6.2, 6.3). | `renderStatus` |
| 19 Link format | Straightforward | Write the year for a year together, the sheet id for one sheet (13). | `readHash`, `writeHash` |
| 1, 8 Spoken texts, title | Straightforward | 5.5. | `valueText`, `renderBand` |

Not changed by revision 2: parts 6, 7, 9, 11, 14, 15, 18, 20. (Part 11 has nothing to build:
the one value is applied to every sheet by part 2.)

## 15. Notes for production

- **Thumbnails.** The prototype stitches them in the browser, which costs 37 TileJSON
  requests (48 kB) and 134 small tile requests (647 kB, two of them empty 404s): 171
  requests, about 0.7 MB, in the background after the base map is idle, the same on phone
  and desktop. After that a fast drag across the whole ruler makes **no** request at all;
  letting go on 1924 then loads 40 sheet tiles (251 kB) at 1440 × 900 or 15 (67 kB) at
  390 × 844, plus the satellite tiles for the camera move. Build-time files (one small WebP
  per sheet, 37 files, plus a JSON of corner coordinates) remove the TileJSON round trips
  and most of that traffic, and make the first drag instant even on a slow line. Until the
  thumbnails arrive the design still works: the sheet simply appears with its tiles.
- **404s in the console** come from tiles in the empty corners of a sheet. They are expected.
- **Sharp tiles** are requested as WebP (`.webp`, `@2x` on dense screens) because WebP keeps
  the transparent surround of a sheet; tile size 256.
- **Labels** ("Bugünün yer adları") use the app's `ensureLabels` unchanged, including its
  font and vector-tile sources.
- **`window.__sade`** in `sade.js` exists only for the screenshot and check scripts. Do not
  ship it. The same goes for the `ac` and `hata` hash keys and `simulateFailure`.
- **[R2] A year together costs one sheet's requests per sheet.** At 1939 that is three
  TileJSON-backed sources instead of one; all three are small, so the tile count is about
  that of one large sheet. Thumbnails: nothing new, every sheet already has one.
- **[R2] The rule lives in one place.** `INSIDE`, `INSET` and `IN_SIGHT` at the top of
  `grup.js` are the only numbers; "Tarihsiz never together" is the `kind === 'year'` test
  where the stops are built. A new sheet in the catalog is classified by the same function,
  with nothing to maintain by hand; add a unit test that prints the result for every stop
  with several sheets, so a change in the catalog that flips a year is noticed.
- **[R2] Overlap inside a pile** (end of 6.5): known and accepted. Do not try to fix it with
  per-sheet opacity.
- **CSS variables set from script:** `--ayrac` (divider position, on the stage), `--taban`
  (ruler baseline), `--oran` (filled part of the opacity track). `--cekmece` (drawer width)
  and `--uyari-pay` (room for the notice chip) are set by CSS from `data-yuzey` and
  `data-uyari` on the root element.
- **Class and id names** in the prototype are Turkish and short; rename freely, the spec
  does not depend on them.
- The prototype is plain modules; in the app, `cetvel.js` and the `Yigin` class can stay
  framework-free behind thin React wrappers, and `sade.js` becomes components and state.

## 16. Checks made on the prototype

All checks ran with Playwright (Chromium) against the prototype on the real tilesets. The
scripts are in `/tmp/sade-design/` (not part of the repository); re-create them as tests when
the design is built.

| Check | Result |
|---|---|
| **Overlap**, ten sizes (320×568, 375×667, 390×844, 430×932, 768×1024, 1024×768, 844×390, 1366×768, 1440×900, 1920×1080) × 24–26 states each (idle, mid-drag, sheet, each card, menu, search with results, all layers, compare at both ends, notice chip with and without a card, credits, toast) | No interface element overlaps another or leaves the screen; no control under 44 × 44 px. |
| **Functions**, 70 checks at 1366×768 (mouse, keyboard), 390×844 (touch) and 1024×768 (error, deep link, reduced motion) | 70 pass. Covers the ruler (drag, tap, every key, spoken values), layer change, chooser, compare (drag and keys), opacity, all layers with filter, info, labels, search, share, About, off-screen notice, error and retry, link restore. |
| **Every sheet is found**: 37 sheets × 6 start views (start, far out, Kızılay close, Ulus very close, Gölbaşı, Sincan) × 3 sizes = 666 selections | In all 666 the sheet ends up in view. Least share of the visible map covered: 17% at 1440×900, 22% at 390×844, 8% at 844×390 (a tall sheet, fully shown, 111 × 203 px). |
| **Pixels really change**: before/after pictures of the map for all 37 sheets, 3 start views at 1440×900 and 1 at 390×844 = 148 selections | 148 of 148 change at least 5% of the visible map; the smallest change is 20%. |
| **Contrast**, computed from the rendered page: 1,207 text runs in 13 states at 1440×900, 390×844 and 844×390 | None below 4.5:1; the lowest is 5.12:1 (the red arrow of the hint). |
| **Request budget** | See section 15, Thumbnails. First view: 15 satellite tiles at 1440×900, 6 at 390×844. |
| **Screenshots** looked at one by one: 1440×900, 390×844, 320×568, 844×390 × idle, mid-slide, sheet, year with several sheets, compare, all layers, info | Final round in `/tmp/sade-design/shots/final/`. |

Not checked: real screen readers (the roles, names and values were read from the accessibility
tree, not listened to in VoiceOver or TalkBack), Safari and Firefox, real phones, and a slow
network (the two-step loading was designed for it but only observed on a fast line).
