# Replicating the radar panel

This is the step-by-step recipe the control was built from. It is written for a human **or another AI** who needs to rebuild it from scratch — every constant, layer, and decision below is load-bearing. The verified reference is `radar-panel.html` (standalone) and `examples/design-system.html` (module).

## 0. Reference material (shipped in this repo)

- `radar-panel-example.png` — the original screenshot this is a faithful copy/improvement of.
- `assets/demo.mp4` — short loop of the control in motion.
- `radar-panel.html` — the verified standalone demo (use this as the source of truth).
- `assets/screenshot.png` — capture of the standalone demo.

Nothing in this recipe is guessed — every number was measured off the reference image/video.

## 1. Geometry (SVG user units)

```
viewBox:  "20 20 860 860"   (860×860, 20px padding on each side)
center:   CX = CY = 450
radius:   R  = 365                     (outer clock ring)
rings:    r = 105 (inner, devices) · 175 (middle, open door) · 255 (outer, gateway dropped it)
ticks:    24 major/minor ticks, 15° apart; major every 3h (45°)
labels:   major-hour text at r = R + 26; cardinals (0/6/12/18h) set bigger
```

Angle convention: **midnight at the top, time runs clockwise**. A dot at `hours` (0–24, e.g. 14.2333 = 2:14 PM) is placed at:

```
deg = hours * 15
x = CX + r * sin(deg)
y = CY − r * cos(deg)
```

Sun/night geometry (degrees clockwise from top):

```
SUNRISE = 112.5°   (~7:30 AM)
SUNSET  = 245°     (~4:20 PM)
night wedge = polarPath(SUNSET, SUNRISE, R) — the top-right-through-top sector
static cone = polarPath(196.5, 230.5, R) — "now" cone, teal radial gradient
now line     = from r = 74 to r = R + 16 at NOW_DEG = nowHours * 15
now label    = "now" at r = R + 42, italic cyan
```

`polarPath(degA, degB, r)`:

```
M CX CY  L pt(degA, r)  A r r 0 largeArc 1 pt(degB, r)  Z
largeArc = |degB − degA| > 180 ? 1 : 0
```

## 2. Layers (draw order, bottom → top)

1. **Base circle** — `fill:url(#dayGrad)`, `stroke:#6e6a7d`, `stroke-width:1.5`
2. **Night wedge** — `fill:url(#nightGrad)`
3. **Dotted rings** — `stroke:#a5a2b3`, `stroke-dasharray:2.2 7`, opacity `.5`
4. **Ticks + labels** (24 ticks, cardinals bigger)
5. **Ring labels** — DEVICES (r=140), GATEWAY (r=218), INTERNET EDGE (r=312), all at 131°
6. **Night label** — "night" at 0°, r = 298, lowercase
7. **Ping ring** — class `ping-ring` (scale .16→.95, opacity .38→0, 3.8s)
8. **Static cone** — class `cone` path, `fill:url(#coneGrad)`
9. **Rotating sweep** — group `.sweep-rotator` (CSS `animation: sweepSpin 13s linear infinite`, `transform-origin:450px 450px`):
   - smooth fading trail: 90 `0.5°`-wide sector slices spanning `-45°` to `0` (radius `R`) filled `#7ca0c4`, `fill-opacity = 0.62 * (1 - t)^1.2` where `t` is the slice's midpoint distance from the blade (in degrees) divided by `45` — brightest at the blade, fading to invisible at the far edge
   - thin blade line at angle 0 from center to `R + 6`, stroke `#b5e6f5`, width 2.8, drop-shadow
10. **Now line + "now" label** — thin cyan line with darker wide shadow line beneath it
11. **HOME center** — glow circle r=92 (`url(#homeGlow)`), body circle r=66 (`.home-body`), house outline icon, "HOME" text at +40
12. **Events** — each event group, then `svg.appendChild(g)` to raise on top:
    - halo circle r=27 (severity high — permanent) or r=24 (hover-only), `url(#halo-<dir>)`
    - dashed "worth a look" ring r=18.5, `stroke-dasharray:4.5 5.5`, spins 14s
    - decorative focus ring r=22.5 (keyboard only)
    - core circle r=ev.core, colored, dark 2.5px stroke + drop-shadow, plus a white highlight dot at `(−28%, −32%)` r=30%
    - label pill: `<text>` + `<rect>` behind it (rounded 9px), offset from the dot by `ev.label`
    - dots get `tabindex="0" role="button" aria-pressed` + `aria-label`
13. **Events list rows** (in the rail, not the SVG)

## 3. Rotating sweep + trail — the nuance

The steady, visible "now" hand is **not** what moves. What moves is the sweep: a thin blade with a **smooth fading trail** behind it (thin 0.5°-slice sectors, brightest nearest the blade, spanning ~45°). It rotates over `13s/rev`, clockwise. The trail is drawn on top of the day/night regions and the static cone. The static now-hand/cone stays put and its teal cone fades outward (`coneGrad`: center 34% opacity → 13% at 58% → 0% at 100%).

Center the trail **behind** the blade: each slice is a sector `polarPath(-a1, -a0, R)` inside a group rotated by CSS `transform: rotate()`. Because the group rotates clockwise, the trail trails counterclockwise of the blade.

**First load is special:** the trail is hidden until the blade has swept past it. The bands live in a `.trail-bands` sub-group clipped by a `<clipPath>` (sector from `-elapsed°` to `0` in the rotating group's frame, radius `R`). A one-shot rAF loop (`performance.now()`) rewrites the clip's `d` each frame until the blade has swept the full ~45° span (`elapsed >= 45` → drop the clip and stop the loop). Once the page has loaded past that point the trail simply shows in full, as on every subsequent frame and every revolution. If the sweep animation runs at a different speed, keep the rAF timing in sync by reading `getComputedStyle(sweep).animationDuration`. Skip the clip entirely under `prefers-reduced-motion` (the static full trail is the calm state) and when the blade is pinned (`?blade=<deg>`) — both want the full trail immediately.

## 4. Events data (reference scene)

```js
{ id, day, time, hours, dir, severity, worth, title, sub, detail, r, core, label, modal }
```
See the README for the full schema and the `examples/design-system.html` for a complete example. The reference events (2024-era demo data):

| id | time | dir | severity | worth | r |
|----|------|-----|----------|-------|---|
| e1 | Today 1:04 PM | out | low | ✔ | 160 |
| e2 | Today 11:04 AM | in | high | — | 293 |
| e3 | Yesterday 9:18 PM | in | low | — | 135 |
| e4 | Yesterday 8:03 PM | out | high | ✔ | 140 |

Angles: e1 = 13.0667h (196°), e2 = 11.0667h (166°), e3 = 21.3h (320°), e4 = 20.05h (301°).

## 5. Palette (dark theme)

| token | value |
|---|---|
| page bg | `#1f1e24` → radial `#2c2b33` top |
| panel | `linear-gradient(180deg, #32313a 0%, #2b2a32 60%)` |
| inset / border / soft border | `#232228` / `#3c3946` / `#34323d` |
| text / muted / dim | `#edeaf2` / `#a5a2b1` / `#7e7b8d` |
| cyan / red / purple | `#2ae2e8` / `#ff5f56` / `#d98af5` |
| tick ring | `#8b8796` |
| night gradient | `#524c6d` → `#3e3a53` (linear, 45°) |
| day gradient | `#35333d` → `#2e2d35` (78%) → `#2a2931` (radial, 72%) |
| cone gradient | cyan `.34` → `.13` → `0` (radial, 54%) |
| home glow | cyan `.28` → `0` (radial) |
| halo | per-dir rgba(.5) → .22 → 0 (radial) |
| blade | `#b5e6f5` |
| trail | `#7ca0c4` |
| now line / shadow | `#2ae2e8` / `#2ae2e8` (.35 opacity, 8px) |

## 6. Interactivity

- **Tooltip** — on dot/list-row hover or focus; positioned with SVG→pixel transform (`svgRect` + viewBox math); falls back below the dot if near the top edge.
- **Selection** — click dot/row (or Enter/Space) → `.is-selected` on the dot (scaled + pill-highlight) and the row (chip + left accent).
- **Modal** — opened by the same click; contains status dot, title, lead, table (`auto` grid 148px/1fr), "What it means" paragraph, lookup links, Close pill. Backdrop (fixed, `rgba(13,12,17,.45)` + blur 1.5px, z 50) dims the radar while the topbar and rail stay bright (z 60). Escape / backdrop-click / Close button closes; focus returns to the trigger.
- **Clock** — HH:MM:SS every 1s.
- **Live badge** — pulsing dot (`pulse` keyframes, disabled under reduced-motion).

## 7. What NOT to break

- Do not draw the sweep **over** the dots — events are appended last and re-raised.
- Do not remove the wide shadow line under the now-hand — it sells the glow.
- Do not let the trail escape the outer circle (every trail slice uses `R` as its radius).
- Do not use canvas — the SVG is the source of truth for hit-testing and focus.
- Keep the modal positioned center-over the **radar panel** (computed in JS from `getBoundingClientRect`) — not over the viewport.

## 8. Verify

After any change, run the standalone demo (`radar-panel.html`) and the module demo (`examples/design-system.html`) at 1500×1150 and 430×950:

```bash
chromium-browser --headless --disable-gpu --no-sandbox --window-size=1500,1150 \
  --virtual-time-budget=9000 --hide-scrollbars \
  "file:///abs/path/to/file.html" --screenshot=/tmp/shot.png
# open a modal non-interactively:
"file:///abs/path/to/radar-panel.html?demo=e4"
```

Accept criteria: no console errors; radar, dots and labels match the reference; modal copy matches the video; mobile stacks; no horizontal overflow.
