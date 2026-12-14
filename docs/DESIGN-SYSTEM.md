# Plugging radar-panel into a design system

The control is designed to be **adoptable**, not to impose itself: it is scoped, token-driven, and has no build step or external dependencies.

## What it is

Two files plus CSS:

- `src/radar-panel.css` — all styles, scoped under `[data-radar-panel]`. Every visual value comes from a custom property with a default.
- `src/radar-panel.js` — `window.RadarPanel.mount(rootEl, options)`, plus `destroy()`. No dependencies, no build step, ES5-ish code (runs in any modern browser).

## Integration contract

1. Import the CSS once in your page (or once per route shell).
2. Mount with your data:

```js
const radar = RadarPanel.mount(document.querySelector('#traffic'), {
  events: eventsFromYourBackend,   // required
  nowHours: 'live',                // or a fixed 24h value
  title: 'Network activity',
  onSelect: (ev) => routeTo('/event/' + ev.id),
  onModalClose: () => routeBack(),
});
```

3. On teardown (route change): `radar.destroy()` — removes the DOM, clears timers, and removes the document-level keydown listener. If you don't call it, the interval and listeners leak.
4. Never manipulate the control's internals — use the callback hooks and `radar.openModal(event)` / `radar.closeModal()`.

The root element can be **any** container you own. You decide its width, padding, and surrounding chrome.

## Tokens (theming)

Everything is a CSS custom property with a sensible dark default. Override on the root (or any ancestor) — inheriting works both down and up:

```css
.traffic-card {
  --radar-bg: #0f0e13;
  --radar-panel: #1a1820;
  --radar-panel-2: #211e28;
  --radar-cyan: #45f0ff;      /* brand color */
  --radar-border: #2b2836;
  --radar-border-soft: #29262f;
  --radar-text: #f2f1f7;
  --radar-radius: 22px;
}
```

Full token list with defaults is in `src/radar-panel.css`. The tokens power the SVG gradients too (`stop-color: var(--radar-...)`), so the day/night wedges, trail, blade, halos and HOME glow all follow the theme.

**Tip:** the dark default theme is the right starting point for a dark design system; the example light theme shows how a light wardrobe works.

## Options (sketch)

See the README for the full table. The ones consumers usually want:

- `events` — required, schema documented in the README.
- `nowHours: 'live'` — computes from the clock (uses the current hour) instead of the fixed demo value.
- `sweep: false` — static sweep (good for embedded/quiet contexts).
- `ping: false` — no expanding ring.
- `liveBadge` / `clock` — show or hide the header chrome.
- `rail: false` — radar + caption only.
- `demoHook` — opt-in `?demo=<eventId>` modal auto-open (demos/review only).

## Accessibility

The control bakes accessibility in:

- Dots and list rows are `<button>`-equivalents (`role`, `tabindex`, focus ring).
- `aria-pressed` + `aria-label` on both.
- The modal is `role="dialog"` + `aria-modal` + `aria-labelledby`, with a focus trap and focus-restore on close.
- `prefers-reduced-motion` disables all animation.
- The grid collapses responsively at 1180/900/520 px.

When you build your own shell around the control, keep these props: don't remove the `data-radar-panel` attribute (it drives all styles), don't set `display: contents`/`overflow: hidden` on the root without checking the modal positioning, and don't strip `role`/`tabindex` from the buttons.

## Known constraints

- **Backdrop is viewport-fixed.** Clicking another control while the modal is open closes it, and the scrim covers the whole viewport. `rail` (and the header) is deliberately kept bright — like the source design.
- **The modal is positioned over the radar panel**, computed in JS. If the panel is very tall or scrolled, the modal still centers on the panel — the scrim keeps focus on it.
- **`?demo=<eventId>`** can open a modal on page load; leave `demoHook: false` in production pages and pass explicit triggers.
- **SVG-only rendering** means no canvas hiccups; drag/pan is not implemented (by design).

## Testing in a design system

1. Smoke: mount + `radar.destroy()` in the test that renders the page — asserts DOM exists and tears down.
2. Golden: screenshot-compare `radar-panel.html` and `examples/design-system.html` at desktop and mobile widths.
3. Interaction: click a dot → modal opens; Escape closes; the dot is `aria-pressed` while open.
