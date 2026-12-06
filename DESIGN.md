# Boba design

Boba helps customers order bubble tea from their phones during a stall rush. Customers show an order number, pay the saved total and collect at the counter. Staff retrieve the original order by number.

## Visual system

UI/UX Pro Max informed the flat interface, strong serif headings, simple controls and mobile-first layout. The ordering flow opens directly to the menu so a customer scanning the stall QR code can act immediately. Cream and warm paper backgrounds evoke milk tea, deep green marks primary actions, and a clay-toned alert signals changes that need attention.

| Token | Value | Use |
| --- | --- | --- |
| Paper | #FBF4E8 | App background |
| Surface | #FFFCF5 | Cards and editable forms |
| Ink | #2D211B | Main text |
| Muted ink | #645448 | Secondary text |
| Deep green | #263D30 | Navigation, selected controls, primary buttons and ticket |
| Amber | #E8B37D | Prototype banner |
| Clay | #872C25 | Availability and price warnings |

Georgia gives headings and ticket numbers their shape. System sans-serif keeps prices, form choices and labels readable at a 16 px base. The spacing rhythm is 4, 8, 16, 24 and 48 px. Customer forms use one column with a readable max width. Menus and owner cards reflow as space permits. The primary action stays near the thumb on long forms. Controls have a 44 px minimum height, visible keyboard focus and native input semantics. Sold-out and selected states have text or native checked state. The prototype uses a single light theme and minimal motion.

## Screens and states

| Screen | Behavior |
| --- | --- |
| Menu | Five starter drinks, both size prices, sold-out state, cart count and a counter access link for demo navigation |
| Customise cup | Regular size, sugar and ice by default. Shared optional toppings with one checkbox per topping. The button shows the running cup price. |
| Review | Each cup has quantity one and its own size, base price, sugar, ice and priced toppings. Edit or remove any cup. A changed price requires another review and submit. A sold-out choice must be removed or replaced. |
| Confirmation | Large order number, counter instructions and an itemised copy of the saved order |
| Counter access | Demo staff and owner roles. Staff can see orders. Owners also see menu controls. |
| Active orders | Order number, timestamp, cup count, saved total and lookup by number. Existing records are available by number after collection. |
| Staff order detail | Saved itemisation and total. Mark collected becomes available after payment and handoff are checked. |
| Owner menu | Edit drink names, HTTPS photo URLs, size prices, topping prices and sold-out flags. |

## Prototype and implementation handoff

- The entry point is `index.html`. Styles, scripts, starter data and illustrated placeholder drinks are embedded. Replace the illustrations with stall photos once supplied.
- The prototype uses sample state in one browser tab. Refreshing resets the demo. The counter responds to submissions in that tab. Role selection and double-tap protection are simulated.
- In production, protect counter actions on the server, refresh the active queue across devices, and store immutable order snapshots and idempotency keys. Revalidate availability and prices before saving, and recalculate in whole sen on the server. A retry after a lost response must retrieve the original order number.
- The QR poster and shared link should point to the same Railway menu URL. Customers pay and collect at the counter.
- Hosted checks live in `.github/workflows/mockup.yml`. The Playwright acceptance script is `tests/mockup.spec.cjs`. The workflow also checks embedded JavaScript syntax. The prototype uses plain HTML, CSS and JavaScript with no configured formatter.
