# Responsive pass — what changed and why

Goal: fix the mobile experience without changing the desktop UI/UX.
Every change below is scoped to small screens (`sm:` and below, or a
hover-capable device check), so at `sm` (640px) and up the site renders
as before, except where noted.

Your code was already partly responsive (collapsing grids, a scrollable
tab bar, a horizontally scrolling audit table, 16px form inputs that
stop iOS auto-zoom). This pass fixes the remaining phone problems:

## Foundation

- `app/layout.tsx` — viewport is now explicit: `width: device-width`,
  `initialScale: 1`, `viewportFit: "cover"` (was only `themeColor`).
- `app/globals.css` — global safety net:
  - `overflow-x: clip` on `html`/`body` so no wide child (floating
    cards, long words) can create a sideways scroll on phones. `clip`
    is used instead of `hidden` so sticky headers keep working.
  - long words/emails wrap instead of overflowing (`overflow-wrap`).
  - images/SVG/video can never exceed their container.
  - new `scrollbar-none` utility (Tailwind v4 `@utility`).
- `constants/ui.ts`
  - `xs` buttons are 36px tall on phones (32px was under the usable
    touch size), back to 32px from `sm` up.
  - Card "lift" hover now only applies on devices that can actually
    hover (`@media (hover:hover)`). On touch screens a tapped card no
    longer stays lifted.

## App shell (patient / doctor / nurse / reception / admin)

- `components/app-shell.tsx` — side padding `px-4` and main padding
  `py-6` on phones; original `px-5 py-8` from `sm` up.
- `components/nav-links.tsx` — tab bar still scrolls sideways, but the
  scrollbar is hidden and every tab is at least 44px tall to tap.
- `components/ui/card.tsx` — `p-5` on phones, `p-6` from `sm` up.
- `components/ui/page-header.tsx` — on phones the header stacks and
  its action buttons go under the title instead of squeezing beside
  it; original row layout from `sm` up.
- `components/demo-bar.tsx` — `px-4` on phones.

## Landing page (`app/page.tsx`)

- Header: the CTA reads "Account" on phones ("Go to your account" +
  logo + theme toggle overflowed a 360px screen); full label from
  `sm` up.
- Hero: less top/bottom space and gap on phones, intro text steps
  `text-lg → text-base`, and the two hero buttons stack full-width
  under 480px, returning to the original row above that.
- All sections: `px-4 py-12` on phones (was `px-5 py-16`), original
  spacing from `sm` up. Section headings step `text-3xl → text-2xl`
  on phones.
- Bottom CTA panel: `px-5 py-10` on phones, original `px-8 py-14`
  from `sm` up.
- `components/landing-page/product-preview.tsx` — floating
  "Appointment confirmed" / "Vitals recorded" badges sat 12px off
  screen on phones; now 4px inset. Card padding `p-4` on phones.
- `components/ui/button-link.tsx` — gained an optional `className`
  prop (no visual change by itself) so callers can size links
  responsively.

## Booking calendar (the tightest screen in the app)

- `components/calendar/month-grid.tsx` — on phones the 7 columns use
  `gap-1`, cells are `min-h-14 p-1` with 10px "open/total" labels;
  original `gap-2 / min-h-20 / p-2` from `sm` up.
- `components/calendar/date-tile.tsx` — tile is `w-14 h-16` with a
  smaller day number on phones, original size from `sm` up, so list
  rows have room for the doctor name + status badge.

## Pages

- `app/reception/page.tsx` — **overflow bug fixed:** the cancel-reason
  input was `w-72` with no cap, overflowing a 360px screen once page
  padding was added. Now `w-72 max-w-full` (same pattern you already
  used in `requests-list.tsx` / doctor queue).
- Login / setup-2fa / verify-2fa — outer padding steps down on
  phones; login card is `p-5` on phones, `p-8` from `sm` up.
- Patient dashboard — hero panel `p-5` on phones; appointment rows
  use tighter gap/padding on phones.
- Appointments, doctor queue, nurse, reception — card/row padding
  steps down on phones (`p-4 → sm:p-5`), desktop unchanged.

## Not changed

- No routes, data fetching, server actions, or Supabase code touched.
- The admin audit table still scrolls horizontally on purpose — a
  640px-minimum log table is clearer scrolled than squeezed.
- Desktop (`sm` and up) classes are the original values everywhere.

## Verification

- `npx tsc --noEmit` — passes.
- `npm run build` — passes, all 36 routes build.
- Not tested against your live Supabase data (the zip had no `.env`,
  correctly): locally, `/login` renders 200 and `/` returns the same
  "Supabase URL and Key are required" error the original code gives
  without env vars. Drop these files in, keep your `.env`, and run
  your usual dev server to check it with real data.
