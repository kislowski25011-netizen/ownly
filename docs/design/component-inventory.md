# Component inventory

Behaviour that is hard to get right for keyboards and screen readers (dialogs, menus) comes from Radix. The look is ours. shadcn/ui was considered: it is the same basis with a finished look that would have been replaced almost entirely.

## Shared controls, `src/components/ui`

| Component | Use | Note |
|---|---|---|
| `Button` | primary, secondary, quiet, danger. Sizes sm, md, lg, icon | `pending` locks it and shows a spinner |
| `Field` | Label, hint, error around any input | Connects hint and error for screen readers |
| `Input`, `Textarea`, `Select`, `Checkbox` | Native elements, styled | Native pickers on phones |
| `MoneyInput` | Amounts | Accepts "1.299,95" and "1,299.95", returns whole cents |
| `FormError` | Errors for the whole form | Announced at once |
| `Dialog` | Short tasks | Sheet from below on phones |
| `ConfirmButton` | Everything that deletes | Says what goes with it |
| `Menu` | Account menu | |
| `Status`, `Tag`, `SampleTag` | State as word and dot, small labels | |
| `Notice`, `Empty`, `Skeleton`, `PageSkeleton` | Messages, empty and loading states | |
| `PageHeader`, `Section`, `Panel`, `Facts` | Page structure | |
| `Lifeline`, `MiniLifeline` | The line of a purchase | Full on a purchase, small in lists |
| `BarChart`, `Meter` | Months, budget | Values readable without the mouse |
| `AnimatedMoney` | An amount that changes | Only for a change after an action |
| `useAction`, `keepValues` | Running a server action | Pending, errors, lost connection |

## Frame, `src/components/layout`

`Shell` (sidebar, phone bar, account menu), `Logo` (a ring in segments, the lifeline closed into a circle), `nav-items`.

## By feature, `src/features/<name>/components`

| Feature | Components |
|---|---|
| orders | Row, filters, form, delivered and warranty dialogs |
| returns | Start a return, next step, message to the shop, notes |
| tracking | Parcel with status, history, dialog to add one |
| documents | Upload, details, reading, search |
| spending | Monthly budget, budget period |
| assistant | Conversation |
| overview | Notices |
| settings | First steps, profile, theme, AI consent, deletion |
| marketing | Movable example, waiting list |

Orders: `stage.tsx` (photos or the sign for a missing one, and the way of the object between two pages), `order-tile.tsx` (tile and table), `at-a-glance.tsx`, `receipt.tsx`, `copy-number.tsx`, `photo-button.tsx`.

## Rules

A component belongs in `ui` when two features need it and it knows nothing about orders. It gets data and callbacks and loads nothing itself. New variants need two uses.
