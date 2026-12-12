# Project memory

## Product intent & audience

- Project is an ERP web application; user goal is UI-only enhancement.
- Hard constraint: do not change the existing color theme or application logic — visual/CSS-only refinements.
- Target look: professional.

## Brand personality & voice

- Professional, polished, business-grade tone; concise, confident communication about UI changes.

## Visual design & UX direction

- Existing color palette and logic are treated as fixed; enhancements layered via CSS only.
- Applied polish patterns (good candidates for consistency in future work):
  - Cards/tables: crisper header dividers, column separators in table headers.
  - Numeric alignment (vertical alignment of numbers in tables and stat tiles).
  - Micro-interactions: soft entrance animation for modal panels, subtle press feedback on sidebar links, hover affordance on form fields.
  - Typography: balanced heading wrapping, tighter heading spacing, brand-blue text selection highlight.
- Accessibility: all motion respects `prefers-reduced-motion`.
- App structure: shell with sidebar navigation, dashboard, login page, tables, stat tiles, modals, forms.

## Decisions, constraints & rationale

- CSS-only polish pass chosen to guarantee zero behavioral or theme changes; build verified clean after changes.
- Polish prioritized on most visible surfaces (login, dashboard, navbar/shell).

## Open questions & assumptions

- Assumed existing theme/colors are intentional and must be preserved long-term.
- Whether deeper restructuring (layout/component changes) is ever allowed is unconfirmed — default to CSS-only unless told otherwise.
- No `.bolt/prompt` global instructions currently provided.