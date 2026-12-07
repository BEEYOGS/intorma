# INTORMA --- Complete UI/UX Reconstruction

## Geist Design System · Anti-Slop · Premium Product Experience

**Project:** https://in-torma.vercel.app/\
**Primary design reference:** https://vercel.com/geist

You are acting as a Principal Product Designer, Senior UI/UX Engineer,
Design Systems Architect, and Senior Frontend Engineer.

Your mission is to transform the existing INTORMA application into a
premium, production-grade digital product.

This is a **full application-wide UI/UX reconstruction**, not a color
refresh or landing-page-only redesign.

Do not merely change CSS. Reconsider visual hierarchy, interaction
patterns, information architecture, component architecture, spacing,
typography, responsive behavior, and the overall product experience.

The result must look intentionally designed by an experienced product
design team.

------------------------------------------------------------------------

# 1. Design North Star

Use Geist as a design philosophy and visual foundation.

Reference: - https://vercel.com/geist -
https://vercel.com/geist/colors - https://vercel.com/geist/typography -
https://vercel.com/geist/materials -
https://vercel.com/geist/introduction

Additional product-quality references: - Vercel - Linear - Raycast -
Stripe

Do not blindly copy Vercel's branding, layouts, logos, or exact product
interfaces. Create a distinctive INTORMA identity using the principles
of Geist.

### Design direction

-   Precision-first interface
-   Minimalist but not empty
-   Premium dark surfaces
-   Strong typography hierarchy
-   Restrained color usage
-   Carefully designed information density
-   Precise alignment and spacing
-   Subtle visual depth
-   Excellent interaction details
-   High-quality responsive layouts

The interface must feel refined, functional, confident, and timeless.

# 2. Anti-Slop Design Rules

AI-generated generic UI patterns are not acceptable.

Avoid: 1. Random gradient backgrounds everywhere. 2. Excessive
glassmorphism and backdrop blur. 3. Putting every element inside a
rounded card. 4. Oversized headings without purpose. 5. Generic
purple-to-blue gradients on every button. 6. Random decorative circles,
blobs, and floating ornaments. 7. Unnecessary glowing borders. 8.
Excessive pill-shaped buttons. 9. Repetitive dashboard cards with no
information hierarchy. 10. Randomly mixed icon styles. 11. Excessive
shadows. 12. Inconsistent spacing and arbitrary typography. 13.
Excessive whitespace that reduces usability. 14. Artificial charts with
meaningless data. 15. Emoji replacing professional interface icons. 16.
Unnecessary animations. 17. Generic AI landing-page layouts. 18. Reusing
identical layouts for pages with different purposes.

Every visual element must have a reason to exist.

If a component does not improve usability, hierarchy, feedback, or
comprehension, reconsider whether it belongs.

### Anti-slop quality test

Before approving a page, ask: - Does this look like a real production
SaaS product? - Is the hierarchy immediately understandable? - Are
spacing and alignment intentional? - Does each component have a clear
purpose? - Is the interface visually balanced? - Does the design remain
attractive without gradients? - Does the interface communicate
functionality rather than decoration?

If not, refine it.

# 3. Design System Architecture

Build a centralized design system before redesigning individual pages.

Create reusable design tokens for: - Colors - Typography - Spacing -
Border radius - Border styles - Surface elevations - Shadows - Focus
rings - Transitions - Breakpoints - Component states

Use a consistent 4px spacing foundation.

Suggested spacing scale:

`4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48 / 64 / 80`

Do not randomly assign spacing values.

## Color philosophy

Primary direction: premium neutral dark interface.

Use: - Deep neutral backgrounds - Carefully layered dark surfaces -
High-contrast primary text - Readable secondary text - Restrained
borders - Semantic accent colors

Establish semantic color roles: - Background - Surface - Elevated
surface - Hover surface - Primary foreground - Secondary foreground -
Muted foreground - Border - Focus - Primary action - Success - Warning -
Error - Information

## Gradient philosophy

Preserve a sophisticated, subtle gradient character without turning the
application into a neon template.

Explore: - Mint - Cyan - Blue - Violet - Pink - Amber

Use gradients selectively for: - Important primary actions - Selected
navigation indicators - Featured service highlights - Special
promotional sections - Meaningful data visualization - Subtle ambient
lighting

Possible transitions: - Mint → Cyan - Cyan → Blue - Blue → Violet -
Violet → Pink - Mint → Cyan → Blue → Violet

Gradients must support hierarchy. They must never replace good layout,
typography, or composition.

# 4. Typography System

Use Geist Sans as the primary interface typeface and Geist Mono for: -
Order IDs - Transaction identifiers - Technical metadata - Numerical
metrics - Prices where appropriate - Timestamps - Codes

Establish reusable styles for: - Display headings - Page headings -
Section headings - Card titles - Body text - Supporting text - Form
labels - Metadata - Buttons - Numeric values

Typography must communicate hierarchy through size, weight, line height,
and letter spacing.

Do not make every heading bold. Avoid excessive font sizes and arbitrary
font-weight combinations. Use tabular numerals for financial values and
numerical dashboards.

# 5. Global Application Audit

Before implementation, inspect the complete existing application.

Audit: - All routes, including authenticated routes - All layouts and
shared components - Forms, modals, dialogs, and navigation - Existing
CSS and design tokens - API integrations and data fetching -
Authentication and authorization - Database interactions - Existing
business logic - Responsive behavior

Create a route inventory and identify shared components, duplicated
patterns, visual inconsistencies, and functional risks.

Produce a concise implementation plan before changing the application.
Then continue with implementation; do not stop after the audit.

# 6. Complete Page Redesign

Redesign the entire application.

## A. Customer-facing experience

### Landing page

-   Premium hero composition
-   Strong typographic hierarchy
-   Elegant service presentation
-   Clear primary CTA
-   Trust indicators
-   Carefully structured content sections
-   Refined footer

### Service catalog

-   Professional service discovery
-   Consistent service cards
-   Clear pricing hierarchy
-   Category navigation
-   Search and filtering
-   Meaningful empty states

### Service detail

-   Clear service description
-   Pricing information
-   Available specifications
-   Estimated completion time
-   Strong ordering CTA

### Order creation

-   Intuitive form architecture
-   Clear specification selectors
-   Dynamic price calculation
-   Logical form progression
-   Clear validation
-   Persistent order summary when appropriate

### Checkout

-   Transparent pricing
-   Clear payment instructions
-   Order confirmation
-   Payment status
-   Error and success feedback

### Order tracking

-   Professional timeline
-   Clear status indicators
-   Order metadata
-   Production progress
-   File delivery information

### Information page

-   Well-organized business information
-   Contact information
-   Payment information
-   FAQ
-   Clear communication channels

### Authentication

-   Professional login experience
-   Clear validation
-   Accessible form controls
-   Consistent authentication states

## B. Admin experience

### Admin overview

-   Revenue overview
-   Order statistics
-   Operational metrics
-   Recent activity
-   Meaningful analytics

### Order management

-   Searchable order table
-   Status filters
-   Sorting
-   Pagination
-   Order details
-   Status updates
-   Payment management

### Service management

-   Create, edit, and delete services
-   Confirmation for destructive actions
-   Pricing configuration
-   Service availability
-   Category management

### Customer management

-   Customer information
-   Order history
-   Search and filtering

### Reports

-   Revenue analytics
-   Order trends
-   Service performance
-   Date filtering
-   Export functionality if supported

### Settings

-   Business configuration
-   Payment information
-   Application settings
-   Account management

All administrative pages must share a cohesive visual language.

# 7. Navigation and Information Architecture

Reconsider navigation from the perspective of real users.

Customer navigation should prioritize: - Discover services - Create an
order - Track orders - Get assistance - Account access

Admin navigation should prioritize: - Overview - Orders - Services -
Customers - Reports - Settings

Use clear labels and meaningful grouping. Do not create unnecessary
navigation items. Maintain intuitive navigation on mobile devices.

# 8. Component Design

Build a cohesive component library.

Include: - Button and IconButton - Input and Textarea - Select and
Combobox - Checkbox, Radio, and Switch - Dropdown and Tooltip - Badge
and StatusIndicator - Card - Dialog, Modal, Drawer, and Sheet - Tabs -
Table and Pagination - Breadcrumbs - Toast and Alert - Skeleton and
EmptyState - LoadingState - SearchInput - DatePicker - FormField -
ConfirmationDialog

Every component must have appropriate default, hover, focus, active,
disabled, loading, and error states.

Ensure consistent component behavior and accessibility.

# 9. Interaction Design

Treat interactions as an essential part of the product.

Implement: - Smooth but restrained transitions - Clear hover feedback -
Keyboard navigation - Accessible focus indicators - Proper form
validation - Meaningful loading feedback - Success and error
notifications - Confirmation for destructive actions - Responsive
dropdowns and dialogs - Consistent navigation behavior

Respect `prefers-reduced-motion`. Avoid animation that delays user
actions.

# 10. Iconography

Use one consistent professional icon system, preferably Lucide.

Requirements: - Consistent stroke weight - Consistent icon sizes -
Proper alignment - Semantic icon selection - Consistent navigation icons

Do not mix random icon libraries. Do not use emojis as interface icons.

# 11. Responsive Design

Support: - Large desktop - Standard desktop - Laptop - Tablet - Mobile

Do not simply shrink desktop layouts. Reconsider content hierarchy for
smaller screens.

Ensure: - No horizontal overflow - Comfortable touch targets - Readable
typography - Proper mobile navigation - Responsive tables - Appropriate
card layouts - Usable forms - Accessible dialogs

# 12. Dark and Light Themes

Dark theme is the primary visual identity.

Implement a complete light theme as well.

Both themes must have: - Correct contrast - Appropriate surface
hierarchy - Consistent borders - Semantic colors - Proper component
states

Persist the selected theme. Avoid simple color inversion.

# 13. Technical Implementation

Respect the existing technology stack.

Before installing dependencies: 1. Inspect `package.json`. 2. Inspect
the existing architecture. 3. Identify existing UI libraries and
utilities. 4. Reuse existing infrastructure where appropriate.

Prefer: - Reusable components - Centralized tokens - CSS variables -
Existing UI infrastructure - Server components where appropriate -
Minimal client-side JavaScript - TypeScript correctness - Accessible
semantic HTML

Do not replace the framework without a strong technical reason. Do not
introduce unnecessary dependencies. Avoid giant monolithic page
components.

# 14. Business Logic Preservation

**CRITICAL: This is a UI/UX reconstruction, not permission to destroy
existing application functionality.**

Preserve: - Authentication - Authorization - Database schema - Existing
API contracts - Order creation - Order tracking - Pricing calculations -
Payment workflow - Admin permissions - Customer data - Existing
integrations

Do not replace working features with static mockups.

Do not fabricate: - Orders - Revenue - Customer records - Payment
statuses - Analytics data - Service availability

If a feature is not implemented, identify it clearly rather than
pretending it works.

Do not run destructive database migrations or modify production data
without explicit approval.

# 15. Performance

Maintain excellent application performance.

-   Avoid excessive dependencies
-   Avoid unnecessary re-renders
-   Optimize images
-   Lazy-load expensive components
-   Keep animations lightweight
-   Avoid excessive blur and filters
-   Minimize layout shifts
-   Optimize fonts
-   Avoid unnecessary client components

The result must feel responsive on lower-powered devices.

# 16. Visual Quality Assurance

Do not rely exclusively on reading source code.

Use browser-based visual inspection if available.

For every important route: 1. Open the page. 2. Inspect the layout. 3.
Capture a screenshot. 4. Identify visual defects. 5. Correct spacing and
hierarchy. 6. Check interactions. 7. Test responsive behavior. 8. Repeat
until the result meets the design standard.

Test: - Landing page - Catalog - Service detail - Order workflow -
Checkout - Tracking - Login - Admin overview - Admin orders - Admin
services - Admin settings

Check: - Alignment - Typography - Contrast - Overflow - Responsiveness -
Component consistency - Broken interactions - Console errors -
Accessibility

Do not declare completion based only on a successful build.

# 17. Implementation Strategy

Work in controlled phases.

## Phase 1 --- Discovery

Audit the project and document the existing architecture.

## Phase 2 --- Design System

Create the complete token system, typography, component foundations, and
theme architecture.

## Phase 3 --- Global Shell

Implement shared layouts, navigation, header, footer, and responsive
behavior.

## Phase 4 --- Customer Experience

Redesign all customer-facing pages.

## Phase 5 --- Admin Experience

Redesign all administrative pages.

## Phase 6 --- Interactions

Polish forms, modals, tables, navigation, loading states, and
microinteractions.

## Phase 7 --- Quality Assurance

Run tests, visual inspection, accessibility checks, and performance
improvements.

## Phase 8 --- Final Report

Document: - Routes redesigned - Components created - Design tokens
created - Files modified - Functionality preserved - Tests executed -
Remaining issues

Do not stop after producing a plan. Continue through implementation and
verification.

If an operation could affect production data, security, authentication,
or destructive database operations, stop and request approval first.

# 18. Final Acceptance Criteria

The project is complete only when: - All existing routes have been
audited. - All important pages have been redesigned. - A unified design
system exists. - Typography is consistent. - Spacing is consistent. -
Dark and light themes work. - Responsive layouts work. - Existing
business logic remains functional. - Main user workflows pass testing. -
No fake functionality has been introduced. - No obvious visual
inconsistencies remain. - Build and relevant tests pass. - Visual
inspection has been completed.

## Final Design Objective

Create an unmistakably premium INTORMA product.

Think Vercel's design precision. Think Linear's interaction quality.
Think Stripe's product clarity. But give INTORMA its own visual
identity.

The interface should feel deliberately designed, not AI-generated.

**QUALITY OVER DECORATION.**\
**FUNCTION OVER FASHION.**\
**CONSISTENCY OVER RANDOM CREATIVITY.**\
**CRAFTSMANSHIP OVER GENERIC UI.**

Now begin with a complete project audit, establish the implementation
plan, and execute the redesign.
