---
name: TriageLens clinic bento
description: Cool paper page, white rounded cards, one dark pill navigation, royal-blue and lime cards for neutral facts. Clinical zones keep their own red, amber and green.
colors:
  page: "#f1f0f6"
  card: "#ffffff"
  ink: "#1c1c20"
  obsidian: "#1f1f23"
  muted-text: "#5b5b68"
  muted-fill: "#ececf3"
  control-edge: "#7f7f8e"
  focus-ring: "#1d3ed8"
  brand: "#1d3ed8"
  brand-deep: "#132a9e"
  brand-ink: "#ffffff"
  brand-soft: "#dfe6ff"
  brand-soft-ink: "#0f2276"
  lime: "#cbd87f"
  lime-ink: "#2f3a0c"
  zone-refer: "#fde3dd"
  zone-refer-ink: "#5c1406"
  zone-refer-icon: "#b42f18"
  zone-unsure: "#fdefc8"
  zone-unsure-ink: "#4d3500"
  zone-unsure-icon: "#a87400"
  zone-low: "#def3d6"
  zone-low-ink: "#173f0a"
  zone-low-icon: "#2f8a12"
typography:
  display:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2.25rem, 5vw, 4.5rem)"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.045em"
  title:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "-0.01em"
  label:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.4
rounded:
  control: "9999px"
  tile: "12px"
  card: "18px"
spacing:
  card: "24px"
  gap: "20px"
  page-x: "16px"
  page-x-wide: "32px"
components:
  button-primary:
    backgroundColor: "{colors.obsidian}"
    textColor: "#ffffff"
    rounded: "{rounded.control}"
    height: "56px"
  button-secondary:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "56px"
  card:
    backgroundColor: "{colors.card}"
    rounded: "{rounded.card}"
    padding: "24px"
  nav-pill:
    backgroundColor: "{colors.obsidian}"
    textColor: "#ffffff"
    rounded: "{rounded.control}"
    height: "60px"
---

# Design System: TriageLens clinic bento

## Overview

A calm, soft, rounded interface for a high-stakes job. The page is a cool paper grey. Content sits in white cards with a modest 18 px radius. One dark pill carries navigation: a floating dock at the bottom of a phone, a bar at the top from tablet width up. Two soft accent cards, royal blue and lime, hold neutral facts (counts, readiness) so a screen has rhythm without noise. The one place colour is loud is a clinical result, and there it is red, amber or green with an icon and words.

Direction came from the references the team chose on 15 Dec 2026 (soft bento cards, pill tabs and nav, big numerals, royal blue and lime fields). This replaces the earlier "Letters, clinic under open sky" style and its `sky.css`. Built from shadcn/ui components (Maia preset, radix base), re-tokened here.

The product lives on a 360 px Android phone and on a laptop. Both are first-class. The layout changes shape, it is not a phone column in the middle of a wide screen.

## Colors

- **Page and cards.** `page` is the ground, `card` white sits on it. Never stack a card on a card of the same colour; use `muted-fill` for a tile inside a card.
- **Obsidian** `#1f1f23` is the one dark: navigation, primary buttons, the "Scan an image" card. Text on it is white, or white at 75% for inactive nav (4.5:1 checked).
- **Royal blue and lime** are accents for neutral facts only (saved-case count, "ready without internet"). They never appear on a result, a zone row or anything that states a risk. Lime is too close to the Low risk green.
- **Zones** keep red, amber, green. Words use the dark ink (7:1 on their own field), icons the stronger icon colour (3:1). A zone is never colour alone.
- **Muted text** `#5b5b68` is the lightest text allowed. No light grey text for anything the user must read.
- **Control edges** `#7f7f8e` (3:1 on page and card) for inputs and outlined buttons.

## Typography

Inter Variable, one family. Display 36–72 px, weight 600, tracking -0.045em, leading 1. Titles 24 px. Body 16 px minimum, never smaller for anything actionable. Labels 14 px, weight 500. Tracking tightens as size grows. Numerals in lists use tabular figures (case codes, counts). Open Runde from the old style is retired; one variable font keeps the install small.

## Layout

Mobile first, then reshape.

- **Phone (under 768 px).** One column. Floating dock at the bottom (icon plus label on the active item, icons only on the others). Primary actions sit in a fixed bottom bar on result screens, in thumb reach, with "Screening support only. A clinician decides." above them. Case detail opens as a bottom sheet.
- **Tablet and laptop (768 px and up).** Container up to 72rem, 32 px side margins. Navigation moves to the top pill bar (labels from 1024 px, icons below). Screens become a 12-column bento: Start is a 7/5 grid of four cards; Result puts the zone card (7) beside reference cards (5) with actions inside the zone card; Saved cases is a list (7) beside the open case (5).
- Gaps are 20 px between cards, 24 px inside them. Nothing is left floating: a wide screen always has something on both sides.
- The camera view is the one phone-only surface; on a laptop the same step is "upload an image".

## Elevation & Depth

Flat. Depth comes from tone (card on page) and from one float shadow reserved for the navigation pill. No glow, no gradients, no glass.

## Shapes

Buttons, nav and filter items are full pills. Cards, sheets and dialogs are 18 px, inner tiles 12 px (kept small on purpose: large radii read as toy-like). Buttons, nav, filters and inputs are pills. Icons are lucide, 1.5–2 px stroke. Status is icon plus words in ink, never a tinted chip or a dot badge.

## Components

Always take the shadcn component first: Button, Card, Table, ToggleGroup, Input, Sheet, AlertDialog, Separator, Avatar, Tabs, Switch, Progress, Alert, Empty, Skeleton, Field. Change variants in the component file, not with one-off classes.

- **Button.** Primary obsidian pill, secondary white with a `control-edge` outline. 56 px on result and sheet actions, 48 px minimum anywhere. Icons use `data-icon`.
- **Result.** The zone card is the largest thing on the screen. Not sure leads with Retake; Not sure raised by symptoms leads with Refer; Refer now leads with Refer; Low risk leads with Next person and never with Refer.
- **Delete.** AlertDialog. "Keep the case" is the default (primary) button, "Delete from this phone" is outlined in the refer ink.
- **Filters.** ToggleGroup of pills, 48 px.
- **Tables.** Shadcn Table; secondary columns hide below 640 px; the code is a real button.

## Do's and Don'ts

Do:
- Keep every control 48 px or taller (a test enforces it).
- Put the zone in icon plus words in its ink, on its own field.
- Let uncertainty point to refer or retake.
- Use `t()` strings; add new ones to `en.json`.
- Reshape layouts at 768 px; verify at 390, 820 and 1440.

Don't:
- Put royal blue or lime next to a zone state.
- Use tinted pill badges, dot chips or stamp chips for status.
- Use the words diagnosis, positive, negative, healthy.
- Centre a phone layout in a wide window.
- Use gradients, glass blur or drop shadows on resting cards.

## Known Gaps

- Only Start, Result (four states) and Saved cases are redesigned. Camera, symptoms, retake, review, referrals, map, facility, monitoring, about, dictation and sign-in are not.
- The redesign is reachable as dev previews (`?preview=r-start`, `r-result-refer|unsure|low|raised`, `r-cases`); `App.tsx` still renders the old screens.
- The legacy tests in `src/ui/design.test.ts` still guard `sky.css`; `src/redesign/redesign.test.ts` guards the new tokens and 48 px targets. Both go to one file when the old screens are retired.
- Bundle impact of Tailwind, Radix and Inter on the 300 KB app-shell budget is not measured yet.
- Result screens must go through the safety-reviewer before merging into the app.
