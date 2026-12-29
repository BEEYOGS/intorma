---
name: obsidian-geist-nyx
description: Build crisp, high-contrast dark-mode console UI/UX inspired by OpenCode Console — velvety layered obsidian surfaces (#080808 -> #111111 -> #1a1a1a -> #232323), 0.5px hairline borders, tight 2/4/6/8px radii, Royal Blue (#3b5cf6) stacked action card, scalloped golden crown rosette badge, official brand logo preservation, and the SolidJS + SolidStart 2 + Tailwind CSS v4 + Kobalte + Corvu + Solid Sonner + Shiki stack.
---

# Skill: OpenCode Console Dark Design System (`obsidian-geist-nyx` v2)

Use this design system whenever building or redesigning web apps, admin consoles, dashboards, developer portals, pricing/usage pages, forms, docs, or modals.

> **Replaces legacy v1:** No more orange `#fe500d` / `#f97316` accents, no more `rounded-bl-none`, and no more oversized `rounded-xl` / `rounded-2xl` / heavy drop shadows. Use symmetrical tight radii (`2px / 4px / 6px / 8px`), velvety neutral obsidian layers, `0.5px` hairlines, contrast `#dbdbdb` primary buttons, and Royal Blue `#3b5cf6` reserved for focus/selection and stacked callout cards.

## 1. Recommended Tech Stack (OpenCode Console Parity)
- **Framework & Routing:** `solid-js` (`^1.9.21`), `@solidjs/start` (`^2.2.6`), `@solidjs/router` (`^0.16.3`), `@solidjs/meta` (`^0.29.4`)
- **Styling:** `tailwindcss` v4 + `@tailwindcss/vite` (`^4.3.5`)
- **Accessible Primitives:** `@kobalte/core` (`^0.13.15` for Solid 1.9 — Dialog, DropdownMenu, Switch), `@corvu/drawer` (`^0.2.4` — mobile slide drawer), `solid-sonner` (`^0.3.3` — toasts)
- **Icons:** `lucide-solid` (`^1.96.0`)
- **Docs & Code Highlighting:** `shiki` (`^4.8.2`), `marked` (`^18.4.4`), `marked-shiki` (`^1.2.1`) with theme `github-dark-default`
- **Build & Runtime:** TypeScript + Vite (`^8.4.6`). Support both Node/npm and Bun scripts (`bun:dev` / `bun:build`).
- **When adapting an existing React app:** Keep the exact same CSS tokens, radii, layout, and component rules below without breaking existing API contracts or routes.

## 2. Velvety Layered Obsidian Color System
Elevate surfaces using subtle neutral brightness steps + `0.5px` hairline borders (no heavy glows or washed-out cards):

```css
:root {
  color-scheme: dark;

  /* Layered obsidian surfaces */
  --v2-bg-deep: #080808;       /* Outer frame & flat sidebar */
  --v2-bg-base: #111111;       /* Main framed workspace pane & inputs */
  --v2-bg-layer-01: #1a1a1a;   /* Cards, popovers, dialogs */
  --v2-bg-layer-02: #232323;   /* Segmented controls, icon chips, inset surfaces */
  --v2-bg-layer-03: #2f2f2f;   /* Hover chips, switch track */

  /* Interactive fills */
  --v2-bg-button-neutral: rgba(255, 255, 255, 0.055);
  --v2-bg-button-neutral-hover: rgba(255, 255, 255, 0.095);
  --v2-bg-button-contrast: #dbdbdb;
  --v2-bg-button-contrast-hover: #eeeeee;
  --v2-bg-accent: #3b5cf6;
  --v2-bg-accent-hover: #2c47c8;
  --v2-sidebar-hover: rgba(255, 255, 255, 0.085);
  --v2-row-hover: rgba(255, 255, 255, 0.035);

  /* 0.5px Hairline borders */
  --v2-border-muted: rgba(255, 255, 255, 0.065);
  --v2-border-base: rgba(255, 255, 255, 0.095);
  --v2-border-strong: rgba(255, 255, 255, 0.16);
  --v2-border-focus: #a2bcff;

  /* Text hierarchy */
  --v2-text-base: #fafafa;
  --v2-text-muted: #aeaeae;
  --v2-text-faint: #8e8e8e;
  --v2-text-inverse: #161616;
  --v2-text-accent: #a2bcff;

  /* WCAG AA semantic status tokens */
  --v2-success-bg: #14361d;
  --v2-success-fg: #6bd586;
  --v2-success-border: #1d783c;

  --v2-warning-bg: #4b4025;
  --v2-warning-fg: #f2cf76;
  --v2-warning-border: #ac8833;

  --v2-danger-bg: #461516;
  --v2-danger-fg: #f17471;
  --v2-danger-border: #97252b;

  --v2-info-bg: #021945;
  --v2-info-fg: #7698fd;
  --v2-info-border: #2c47c8;

  /* Tight symmetrical radius scale (NO rounded-bl-none) */
  --radius-xs: 2px;
  --radius-sm: 4px;
  --radius-md: 6px;
  --radius-lg: 8px;

  /* Subtle top-rim elevations */
  --v2-elevation-raised:
    0px -0.5px 0px 0px rgba(255, 255, 255, 0.06),
    0px 0px 0px 0.5px rgba(255, 255, 255, 0.16),
    0px 1px 2px 0px rgba(0, 0, 0, 0.3),
    0px 2px 4px 0px rgba(0, 0, 0, 0.3);
  --v2-elevation-floating:
    0px -0.5px 0px 0px rgba(255, 255, 255, 0.08),
    0px 0px 0px 0.5px rgba(255, 255, 255, 0.16),
    0px 8px 24px -4px rgba(0, 0, 0, 0.45),
    0px 24px 48px -12px rgba(0, 0, 0, 0.5);
  --v2-elevation-button-neutral:
    0px -0.5px 0px 0px rgba(255, 255, 255, 0.1),
    0px 0px 0px 0.5px rgba(255, 255, 255, 0.2),
    0px 1px 2px 0px rgba(0, 0, 0, 0.4);
  --v2-elevation-button-contrast:
    0px -0.5px 0px 0px rgba(255, 255, 255, 0.3),
    0px 0px 0px 0.5px rgba(255, 255, 255, 0.4),
    0px 1px 2px 0px rgba(0, 0, 0, 0.45);
  --v2-elevation-input:
    0px -0.5px 0px 0px rgba(255, 255, 255, 0.06),
    0px 0px 0px 0.5px rgba(255, 255, 255, 0.16),
    0px 1px 2px 0px transparent;

  --ease-out-console: cubic-bezier(0.23, 1, 0.32, 1);
  --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
  --font-sans: "Inter", "Geist", -apple-system, BlinkMacSystemFont, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
```

### Mandatory `::selection` & Focus Rules
- Solid high-contrast selection (never gradients):
  ```css
  ::selection { background-color: var(--v2-bg-accent); color: #ffffff; }
  ```
- Visible focus ring on keyboard navigation:
  ```css
  :focus-visible { outline: 2px solid var(--v2-border-focus); outline-offset: 2px; border-radius: 4px; }
  ```
- Always wrap reusable component classes (`.oc-card`, `.oc-input`, `.oc-btn-*`, `.oc-tag`, `.oc-switch-*`) inside **`@layer components`** so Tailwind v4 spacing utilities (`pl-8`, `pr-9`, etc.) override them cleanly.

## 3. Signature Console Layout & Shell
- **Outer wrapper:** `bg-[#080808] md:gap-2 md:p-2 min-h-dvh flex`
- **Flat collapsible sidebar:** `w-[208px]` expanded / `w-10` collapsed rail on `#080808`, no heavy border — sits directly on the outer canvas.
  - Top workspace switcher (`Kobalte DropdownMenu`)
  - Compact `Search` button (`Ctrl K` monospace hint) opening a `Kobalte Dialog` command palette
  - Collapsible nav groups with a razor-thin vertical `0.5px` connector line (`ml-4 pl-3`) for child links
  - Mobile slide drawer powered by `@corvu/drawer`
- **Framed main pane:** `#111111` with `md:rounded-[6px] md:border-[0.5px] md:border-[var(--v2-border-muted)]`
- **Sticky 48px header:** Breadcrumb on the left (sidebar toggle + `Section > Page`), secondary `Docs` button + high-contrast `#dbdbdb` primary CTA + user avatar menu on the right.
- **Hidden scrollbars:** Keep scrolling smooth with `scrollbar-width: none` / `::-webkit-scrollbar { display: none }`.

## 4. Brand Identity Preservation (Mandatory)
- **NEVER replace, redraw, or abbreviate the user's real brand logo** with a placeholder text box (e.g., `"in"`, `"A"`, or generic initials).
- Always copy and serve the repo's official logo assets (e.g., `/int.svg`, `/int-dark.svg`, `/icon.svg`, `/apple-touch-icon.png`) directly in `public/` with explicit intrinsic `width`/`height` matching the SVG `viewBox` ratio so logos never stretch on narrow viewports.
- Use the full horizontal wordmark on auth pages and the expanded sidebar header; use the official square monogram icon (`/icon.svg`) in collapsed sidebar rails, dropdown items, and favicons.

## 5. Signature Visual Components

### A. Stacked Royal Blue Action Card (`#3b5cf6`)
Use for primary onboarding, "Fokus hari ini", or quick-action rails (one per page max):
```tsx
<div class="relative pt-2">
  <div
    aria-hidden="true"
    class="pointer-events-none absolute inset-x-3 top-0 h-5 rounded-t-[8px] bg-[#283c82]/90"
  />
  <section class="relative rounded-[8px] bg-[#3b5cf6] p-5 text-white shadow-[0_12px_32px_-10px_rgba(59,92,246,0.45),inset_0_1px_0_rgba(255,255,255,0.22)]">
    <h2 class="text-[14px] font-semibold tracking-[-0.01em] text-white">Title</h2>
    <p class="mt-1 text-[13px] leading-5 text-white/80">Concise subtitle:</p>
    <ul class="mt-4 space-y-0.5">
      <li>
        <a href="/next" class="group -mx-2 flex items-center gap-2 rounded-[6px] px-2 py-1.5 text-[13px] font-medium text-white hover:bg-white/10">
          <ChevronRight class="size-3.5 text-white/75 transition-transform group-hover:translate-x-0.5" />
          <span>Action label</span>
        </a>
      </li>
    </ul>
  </section>
</div>
```

### B. 10-Lobe Scalloped Golden Crown Rosette Badge (Owner / Admin)
Overlay on the top-left of a circular neutral avatar/icon (`-left-1.5 -top-1.5`):
```tsx
<svg viewBox="0 0 24 24" class="size-[18px]" fill="none" aria-hidden="true">
  <path
    d="M12 1.2c1.2 0 2.1.85 2.75 1.8.85-.35 2.05-.15 2.85.65s1 2 .65 2.85c.95.65 1.8 1.55 1.8 2.75s-.85 2.1-1.8 2.75c.35.85.15 2.05-.65 2.85s-2 1-2.85.65c-.65.95-1.55 1.8-2.75 1.8s-2.1-.85-2.75-1.8c-.85.35-2.05.15-2.85-.65s-1-2-.65-2.85c-.95-.65-1.8-1.55-1.8-2.75s.85-2.1 1.8-2.75c-.35-.85-.15-2.05.65-2.85s2-1 2.85-.65C9.9 2.05 10.8 1.2 12 1.2Z"
    transform="translate(0 1.35)"
    fill="#d9b44a"
  />
  <path
    d="M7.6 14.3L6.9 9.5l3 2.1L12 8.2l2.1 3.4 3-2.1-.7 4.8H7.6Zm0 1.2h8.8v1.1H7.6v-1.1Z"
    transform="translate(0 -0.8)"
    fill="#6e5718"
  />
</svg>
```

### C. Typography, Data & Motion
- **Body / UI:** `13px` / `20px` `Inter` (or `Geist`), crisp muted hierarchy (`#fafafa` → `#aeaeae` → `#8e8e8e`)
- **KPIs & Headings:** tight tracking (`-0.02em` to `-0.03em`), always `tabular-nums` on numbers, prices, counts, and dates
- **Codes, badges, hotkeys:** `font-mono` `10px–11px`
- **Motion:** smooth non-bouncy `cubic-bezier(0.23, 1, 0.32, 1)` (`140ms–160ms`), respect `prefers-reduced-motion`
- **Shiki + Marked Docs:** render code blocks on `#0d0d0d` with `0.5px solid var(--v2-border-muted)` and `6px` radius.

## 6. Vite Proxy & API Integration Guardrails
- When proxying `/api` in `vite.config.ts`, ALWAYS use a regex key (`"^/api(?:/|\\?|$)"`) instead of bare `"/api"` so frontend routes like `/api-keys` are never intercepted as 404s by the backend proxy.
- Never show fake/hardcoded keys, metrics, or placeholder emails in production routes — wire directly to real backend endpoints (with honest auth prompts when gated by admin permissions) and keep public fallbacks clearly labeled.
- Always coerce IDs with `String(id)` before calling `.slice()`, reset dependent quote/form state immediately when switching selections, and guard debounced fetches with a sequence counter against out-of-order responses.
- Keep `prefers-reduced-motion`, WCAG AA contrast, and clear `:focus-visible` outlines intact.
