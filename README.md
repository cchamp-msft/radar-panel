# radar-panel

A self-contained, themeable **24-hour radar control** for network / threat events — a small, dependency-free piece of UI you can drop into any design system. It is also a single file you can screenshot, fork or replicate exactly.

![radar panel](assets/screenshot.png)

<video src="assets/demo.mp4" controls autoplay muted loop playsinline width="100%"></video>

> Standalone, zero dependencies — open [radar-panel.html](radar-panel.html) in any browser. Source material (`radar-panel-example.png`) remains included for comparison — the reference mp4 was removed in favor of the demo above.

---

## What it is

A dark, clock-face radar summarizing the last 24 hours of network events:

- **Around:** time of day, midnight at the top. The shaded wedge is night (from sunset 245° to sunrise 112.5°, degrees clockwise from top). The thin cyan hand points at "now".
- **Inward:** distance from the middle is how far something got — outer ring = stopped at the internet edge (gateway), middle ring = reached an open door (today: the Plex port forward), inner ring = reached one of your devices or Home Assistant.
- **Color:** red = came in, cyan = went out, purple = honeypot. A **dashed ring** marks an event worth a look (honeypot hit, Very High threat, or one of your own devices opening the connection).

The control is:

- **SVG-only** (no canvas, no animation libraries, no build step),
- **themeable via CSS custom-property tokens** (`--radar-*`), fully scoped under `[data-radar-panel]`,
- **accessible** — dots and list rows are real buttons with focus rings, a modal dialog with a focus trap, `prefers-reduced-motion` support,
- **self-contained** — the standalone demo is one HTML file; the module form is one CSS + one JS file,
- **demo-ready** — ships with a real, verified reference scene (4 events, red dot, dashed rings, the rotating sweep with its smooth fading trail).

## Repo layout

```
radar-panel.html            Standalone demo (zero deps, works from file://)
src/radar-panel.css         Design-system control — scoped styles + tokens
src/radar-panel.js          Design-system control — window.RadarPanel{ mount, version }
examples/design-system.html Consumer demo (dark + light themes via tokens)
assets/screenshot.png       Screenshot of the standalone demo
assets/demo.mp4            Short loop of the control in motion (sweep + trail)
radar-panel-example.png     Reference image (the original screenshot)
docs/REPLICATING.md         Step-by-step recipe to rebuild it from scratch
docs/DESIGN-SYSTEM.md       How to plug the control into a design system
```

## Quick start

**Standalone (no build):** open `radar-panel.html` in a browser. That's it.

**As a design-system control (no build either):**

```html
<link rel="stylesheet" href="src/radar-panel.css">
<div id="card"></div>
<script src="src/radar-panel.js"></script>
<script>
  const radar = RadarPanel.mount(document.getElementById('card'), {
    events: myEvents.map(e => ({
      id: e.id, day: e.day, time: e.time, hours: e.hours, dir: e.dir,
      severity: e.severity, worth: e.worth, title: e.title, sub: e.sub,
      detail: e.detail, r: e.radius, core: 8.5,
      label: { side: 'left', dx: -24, dy: 5 },
      modal: { title: e.title, lead: e.lead, rows: e.rows, mean: e.mean, lookupIp: e.ip },
    })),
  });
  // later: radar.destroy();
</script>
```

See `examples/design-system.html` (opened from the repo root, e.g. `file://…/examples/design-system.html`) for a complete, copy-paste-able consumer — including a second, fully light-themed instance driven purely by custom-property tokens.

## Public API

```js
const radar = RadarPanel.mount(rootEl, options);
radar.openModal(event);   // optional, for wiring your own buttons
radar.closeModal();
radar.destroy();          // removes the DOM, clears timers and key handlers
```

`RadarPanel.version` → `'0.1.0'`.

### Options (all optional except `events`)

| Option | Default | Meaning |
| --- | --- | --- |
| `events` | **required** | array of event objects (schema below) |
| `nowHours` | `14.2333` | 24-hour clock value for the "now" hand (`'live'` computes the current time) |
| `sunrise` / `sunset` | `112.5` / `245` | degrees clockwise from top (~7:30 AM / ~4:20 PM) |
| `radius` / `center` / `viewBox` | `365` / `{450,450}` / `'20 20 860 860'` | geometry |
| `sweep` | `true` | rotating blade + smooth fading trail |
| `ping` | `true` | expanding ping ring from the center |
| `staticCone` | `true` | "now" hand + teal cone |
| `liveBadge` | `true` | "Live" pill in the header |
| `clock` | `true` | HH:MM:SS clock in the header |
| `rail` | `true` | right rail: events list + how-to |
| `caption` | `true` | footer caption |
| `title` / `subtitle` | header copy | header text |
| `listTitle` | `'In the last 24 hours'` | list panel heading |
| `howTo` | default steps | right-rail "how to read it" items, `[[bold, text], …]` |
| `captionText` | default caption | footer text |
| `demoHook` | `false` | enable `?demo=<eventId>` modal auto-open |
| `onHover` / `onSelect` / `onModalOpen` / `onModalClose` | `null` | callbacks `(event)`, `(event\|null)`, `(event)`, `()` |

### Event schema

```js
{
  id: 'e2',                       // string, required
  day: 'Today',                   // string
  time: '11:04 AM',               // string
  hours: 11.0667,                 // 0–24, required — used to place the dot on the face (deg = hours * 15)
  dir: 'in',                      // 'in' (came in) | 'out' (went out) | 'honeypot'
  severity: 'high',               // 'high' | 'low' | 'info' (halo + chip styling)
  worth: false,                   // dashed ring ("worth a look")
  title: 'Threat alert, High',    // full title (list + dot aria-label)
  sub: 'CA in to NREM',           // short label — shown on the radar, in the list, and as the modal subtitle
  detail: 'ET SCAN …',            // monospaced detail string, list + tooltip + modal
  r: 293,                         // distance from center (SVG units) — outer R is 365
  core: 9.5,                      // dot radius (px)
  label: { side: 'below', dy: 34 }, // 'left' | 'right' | 'below' + dx/dy offset
  modal: {                        // optional; shown as the full-detail dialog
    title: 'Threat alert, High',
    lead: 'CA 85.217.149.12 reached NREM on port 32400, …',
    rows: [['When', 'Today, 11:04 AM'], ['Rule', 'ET SCAN …'], …],
    ruleWhatItIs: true,
    mean: 'Routine when it is a scanner …',
    lookupIp: '85.217.149.12'     // if set: "Look up" links + UniFi security log
  }
}
```

Invalid events (missing `id`/`hours`/`dir`/`r`, out-of-range `hours`) throw a clear error on `mount()`.

### Non-events helpers

- The `?demo=<eventId>` URL hook is opt-in (`demoHook: true`) — it opens the modal on load. Used for screenshots and demos; off for real apps.
- All SVG gradients, the trail and the blade come from the same tokens — see `docs/DESIGN-SYSTEM.md`.

## Tokens (theming)

Everything visual is a custom property set on the control root, so `:root` or a theme class on your wrapper restyles the whole control:

```css
.my-theme {
  --radar-bg: #0e0d12; --radar-panel: #19171f; --radar-panel-2: #1e1c25;
  --radar-border: #2e2c38; --radar-border-soft: #27252f;
  --radar-text: #f2f1f7; --radar-muted: #b9b6c7; --radar-dim: #8a8798;
  --radar-cyan: #45f0ff; --radar-red: #ff6a5f; --radar-purple: #d98af5;
  --radar-ring: #a7a3b8; --radar-blade: #a5e3f3; --radar-trail: #7ca0c4;
  --radar-night-a: #2e2b3e; --radar-night-b: #241f33;
  --radar-day-a: #211f2a; --radar-day-b: #1a1820;
  --radar-home-bg: #17151d; --radar-home-text: #c5c1d2;
  --radar-radius: 20px; --radar-font: 'Montserrat', system-ui, sans-serif; --radar-mono: 'Noto Sans Mono', monospace;
  --radar-shadow: 0 18px 44px rgba(0,0,0,.5), inset 0 1px 0 rgba(255,255,255,.06);
}
```

Full token list (with defaults) in `src/radar-panel.css` (the `[data-radar-panel]{…}` block) and `docs/DESIGN-SYSTEM.md`.

## Behavior contract

- **Hover a dot** (or a list row, or focus it): the tooltip on the radar follows the dot; the list row highlights the matching dot.
- **Click a dot** (or row, or Enter/Space on either): the detail modal opens, the dot and row stay selected.
- **Close modal** — Close button, backdrop click, or **Escape** — restores focus to the trigger and clears the selection.
- **Modal behavior** — `role="dialog" aria-modal="true"`, focus trap on Tab/Shift+Tab, dimmed scrim while the header and rail stay bright, backdrop click closes.
- **Reduced motion** — all animations (sweep, ping, dashed rings, live dot, transitions) are disabled under `prefers-reduced-motion: reduce`.
- **Responsive** — grid stacks at `≤1180px`, single column at `≤900px`, tighter spacing at `≤520px`.
- **Destructive events**: nope — `radar.destroy()` is the only teardown.

## Verifying (headless screenshots)

```bash
chromium-browser --headless --disable-gpu --no-sandbox \
  --window-size=1500,1150 --virtual-time-budget=9000 --hide-scrollbars \
  "file://…/radar-panel.html" --screenshot=/tmp/shot.png
```

Notes: virtual-time budgets capture CSS animations at their initial frame, so the sweep sits at 12 AM in captures — it rotates in a real browser. The modal can be opened non-interactively with `?demo=<eventId>` on the standalone demo.

## Docs

- `docs/REPLICATING.md` — the full step-by-step recipe to rebuild this from scratch (geometry, draw order, animations, copy discipline).
- `docs/DESIGN-SYSTEM.md` — how to plug the control into a design system: tokens, options, composition, accessibility checklist.

## License

MIT — see `LICENSE`.
