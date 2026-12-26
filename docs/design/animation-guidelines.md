# Animation guidelines

## What motion is for

1. To show what an action changed. A budget fills, an amount counts to its new value.
2. To show where something comes from. A dialog rises from the bar that opened it.
3. To say that something is working.

Not for greeting, decorating or making a page feel rich.

## Values

| What | Duration | Curve |
|---|---|---|
| Colour and border on hover, press by 1 px | 150 ms | default |
| Fade between pages, overlay | 160 ms | ease-out |
| Dialog on desktop | 180 ms | `--ease` |
| New content rises by 6 px | 280 ms | `--ease` |
| Sheet on phones | 260 ms | `--ease` |
| Lifeline, bars, meter | 500 ms | `--ease` |
| Marker in the sidebar slides to the open page | 300 ms | `--ease` |
| Line of an order grows from the list into its page, and back | 340 ms | `--ease` |

`--ease` is `cubic-bezier(0.2, 0.7, 0.2, 1)`: starts fast and settles. Only `transform` and `opacity` move, so nothing on the page shifts.

## The one signature movement

The small line in a list is the large line on the order page. Opening an order lets it grow into place, so it is clear that it is the same purchase. Only this element takes part, the rest of the page stays usable while it moves. `LifelineMorph` in `components/ui/lifeline.tsx` does it with React's `<ViewTransition>`. The order is loaded when the pointer or finger arrives, otherwise a skeleton of the same shape is shown first. Browsers without the feature simply open the page.

## Limits

- One entrance per view. Lists do not appear row by row.
- Nothing repeats except loading.
- Nobody waits for an animation. Input works at once.
- `prefers-reduced-motion` turns movement off everywhere. A test checks this.

## Tools compared

| Option | Result |
|---|---|
| **CSS, one small counting function and React's `<ViewTransition>` (chosen)** | Covers everything above without extra download |
| Motion | Good for dragging, springs and gestures. We have none, and every visitor would download it. Was installed and removed |
| GSAP | For staged scenes. Too much |
| Lottie | Needs illustrations we do not want |
