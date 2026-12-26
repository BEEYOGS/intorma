---
name: obsidian-geist-nyx
description: Build crisp, high-contrast dark-mode UI/UX in the "Obsidian Geist × Nyx × rounded-bl-none" design language — layered obsidian surfaces, 1px hairline borders, Geist typography, WCAG AA semantic colors, top accent beams, and the signature 3-rounded + sharp bottom-left corner shape.
---

# Skill: Obsidian Geist × Nyx × `rounded-bl-none`

Use this design system whenever building or redesigning web apps, dashboards, landing pages, forms, pricing tables, or modals.

## 1. Signature Shape Rule (Mandatory Identity)
Every card, panel, modal, button, input, select, dropdown, chip, badge, and alert MUST be:
- **Rounded on 3 corners:** top-left, top-right, bottom-right
- **Sharp 90° on bottom-left:** `border-bottom-left-radius: 0` (`rounded-bl-none`)

Tailwind tokens:
- Cards / sections / modals: `rounded-2xl rounded-bl-none`
- Inner panels / KPI boxes: `rounded-xl rounded-bl-none`
- Buttons / inputs / selects / toasts: `rounded-lg rounded-bl-none` or `rounded-md rounded-bl-none`
- Badges / chips: `rounded-md rounded-bl-none`

## 2. Layered Obsidian Color Logic (No Heavy Drop Shadows)
Elevate surfaces using subtle brightness steps + `1px` hairlines:
- **Canvas (Base):** `#050506`
- **Panel / Sidebar / Card:** `#0a0a0d` (with `inset 0 1px 0 rgba(255,255,255,0.04)`)
- **Nested Surface / Inputs:** `#08080b`
- **Active / Featured Card:** `#0d0d11`
- **Hairline Border:** `rgba(255, 255, 255, 0.08)` (hover: `0.16`–`0.25`)
- **Primary Brand Accent:** single vivid accent (e.g. `#fe500d` / `--accent`) with high-contrast dark foreground (`#09090b` / `--on-accent`). Use it **sparingly** — 1 primary CTA per area, active indicators, and featured card beams.
- **Avoid:** generic white cards slapped on dark canvases, neon rainbow gradients, thick colored borders, or `linear-gradient()` inside `::selection`.

## 3. WCAG AA Semantic Color Tokens (Dark Mode)
Use crisp, calibrated colors — never washed-out pastel/salmon:
```css
--danger: #e5484d;
--danger-fg: #ff6166;
--warning: #f5a524;
--warning-fg: #ffbe4f;
--success: #30a46c;
--success-fg: #5bd694;
--info: #3291ff; /* >= 4.5:1 contrast on dark text */
--info-fg: #52a8ff;
```

## 4. Text Selection (`::selection`)
CSS `::selection` does **NOT** support `linear-gradient()`. Always use solid high-contrast colors:
```css
::selection,
input::selection,
textarea::selection {
  background-color: var(--accent, #f97316);
  color: var(--on-accent, #09090b);
}
```

## 5. Typography & Hierarchy
- **Display & UI:** `Geist` / `Inter` with tight tracking (`tracking-[-0.03em]` to `tracking-[-0.045em]`)
- **Numbers / Prices / KPIs / Dates:** always `tabular-nums`
- **Metadata / Micro-labels / Codes:** `font-mono text-[10px] uppercase tracking-[0.14em]`
- **Two-tone Headings:** primary words in `#ffffff`, secondary contrast words in `zinc-500`

## 6. Nyx Signature Accent Beam (Hero / Featured Cards)
On primary hero cards or the single featured pricing tier, add a razor-thin top light beam:
```tsx
<div
  aria-hidden="true"
  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--accent)]/80 to-transparent"
/>
<div
  aria-hidden="true"
  className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-[radial-gradient(ellipse_at_top,rgba(249,115,22,0.12),transparent_70%)]"
/>
```

## 7. Component Checklist
- **Pricing Cards:** Separate individual cards (`gap-5`), never merge inside one shared frame (so every card shows its sharp bottom-left corner). Put strikethrough normal price above huge final price, highlight **one** featured card with solid accent CTA, keep other CTAs dark hairline outlined.
- **Error / Alert States:** `rounded-xl rounded-bl-none border border-[var(--danger)]/55 bg-[var(--danger)]/12` with `--danger` icon and `--danger-fg` title.
- **Forms (`Input`, `Textarea`, `Select`):** `rounded-md rounded-bl-none dark:bg-[#08080b] dark:border-white/[0.1]` with explicit `focus-visible:outline-2 focus-visible:outline-[var(--accent)]`.
- **Touch Targets & A11y:** minimum `44px` (`min-h-11`) on interactive buttons/links, never remove focus outlines without a visible `focus-visible` replacement.
- **Custom Select:** avoid ugly native OS `<select>` popups; style floating menus as `rounded-lg rounded-bl-none dark:bg-[#0a0a0d] dark:border-white/[0.1]`.

## 8. Global CSS Helper Tokens
```css
.shape-card  { border-radius: 1rem 1rem 1rem 0; }
.shape-btn   { border-radius: 0.5rem 0.5rem 0.5rem 0; }
.shape-badge { border-radius: 0.375rem 0.375rem 0.375rem 0; }
```
