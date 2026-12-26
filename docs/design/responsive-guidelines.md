# Responsive guidelines

## Widths

| Range | Layout |
|---|---|
| 320 to 639 | One column. Bottom bar. Dialogs come from below |
| 640 to 1023 | One column with more air, side information in two columns below |
| 1024 to 1279 | Sidebar and content |
| from 1280 | Overview with a second column. Content stops at 1120 px so lines stay readable |

## Rules

- Start at 320 px. That is also what a 1280 px screen shows at 400% zoom.
- Parts that sit in columns of different width react to **their own width**, not to the window (container queries). Order rows do this, because the same row is used in a wide list and a narrow column.
- The lifeline is horizontal on wide screens and vertical on phones. Same data, same order.
- Grid columns use `minmax(0, 1fr)`, so long product names shorten instead of pushing the page wide.
- Touch targets: 40 px for buttons, 44 px for the round add button, never below 24 px.
- Nothing is hidden on phones that exists on desktop. It moves.
- Number fields open the number keyboard. Input text is not smaller than 16 px on phones, so iOS does not zoom.
- The bottom bar leaves room for the home indicator.

## Checked automatically

Every page at 320, 360, 390, 430, 768, 1024, 1280, 1440 and 1920 px: no sideways scrolling (`tests/e2e/pages.spec.ts`). Looked at by eye: all pages at 1280, the main ones at 390. Not checked: real devices, Safari and Firefox.
