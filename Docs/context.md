# Context — Hertzsoft Centralized CRM & Operations System

## Product purpose
Build one secure, cloud-hosted, responsive web application for Hertzsoft Technologies to manage leads, clients, projects, documents, payments, maintenance and renewals in one place. Users must be able to access the same shared records from mobile and desktop browsers.

## Source of truth
The approved baseline is **Hertzsoft Centralized CRM & Operations System — SRS v1.0, dated 15 October 2026**. If this context pack conflicts with that SRS, follow the SRS and flag the conflict instead of guessing.

## Core goals
- Centralize business records rather than scattering them across files and messages.
- Track leads and follow-ups, then convert Won leads into clients without re-entering shared data.
- Link clients, projects, quotations, invoices, payments and renewals.
- Provide search, reminders, permissions, audit history and mobile-friendly pages.
- Build incrementally; keep v1 dependable rather than over-engineered.

## Operating model and access
- Hertzsoft currently operates this ERP with one person and one Administrator account.
- Initial registration creates that Administrator once. Registration closes after an account exists.
- Protected APIs require a JWT; finance, employee records, certificate preview, and other sensitive actions also check the Administrator role. Public certificate serial verification is the intentional exception.
- Do not add separate Sales, Finance, HR, or project-user workflows unless the company later adds operators.

The frontend proxy redirects browser page requests without a token. It is a navigation guard; Express API authentication and authorization remain the security boundary.

## Current implementation snapshot
The repository has expanded beyond the original Phase 1 plan. Current code includes:
- Login, one-time initial Administrator setup, JWT access/refresh tokens and protected API routes.
- Dashboard, lead management, follow-ups, reminders, lead conversion and client records.
- Projects, sub-projects, modules and project activity history.
- Quotations, invoice numbering/conversion, payments and receipts.
- Domain and hosting records with renewal alerts.
- Employee/intern records and certificate/document generation and verification.

The frontend route inventory is under `frontend/src/app`; API modules are under `Backend/src/modules`. Verify each feature’s behavior and completeness in code before treating this list as a claim that every planned acceptance criterion is finished. Basic tasks/calendar, client archive/onboarding checklist, expenses, change requests, and tools register are not represented as complete modules in the current route inventory.

## Remaining planned work
- Basic to-do/calendar and client archive/onboarding checklist.
- Project milestones/tasks and change-request approval history.
- Expense tracking and any additional invoice/receipt workflows required by the approved SRS.
- Tools register, expanded reporting and settings.
- Production backup/restore rehearsal and deployment hardening.

## Explicitly out of scope for v1
- Native Android/iOS applications.
- Offline editing and background sync.
- Automated WhatsApp/SMS campaigns, AI lead scoring or AI business decisions.
- Full payroll, attendance, leave management or statutory accounting.
- Automatic online payments, automatic renewal charges or bank integrations.
- Complex workflow builders and deeply customizable dashboards.

## Quality requirements
- HTTPS, secure password hashing, session expiry and password reset.
- Role/record-level authorization where applicable.
- Audit important changes and preserve payment/document history.
- Regular database and document backups, with a documented restore process.
- Validation, unique IDs, relational integrity, soft-delete/archive for linked records.
- Clear errors when saving fails; paginate larger lists.
- Collect only necessary personal data and restrict HR/finance records.

## Development rules for the coding agent
1. Treat the current code inventory as the implementation snapshot; use the implementation plan for remaining work.
2. Do not invent business rules for tax, shared-lead visibility, document approval or retention. Use configurable defaults and flag unresolved decisions.
3. Do not hard-delete linked business records; archive them where appropriate.
4. Keep quotation, invoice, payment and receipt as distinct concepts.
5. A Won lead may be converted only once. Keep the lead and preserve its history.
6. Do not mark a change request Approved until approval details are recorded.
7. Do not automatically issue/sign HR documents or certificates; require authorized confirmation.
8. Never put secrets, credentials or production data in source control. Configure independent random `JWT_SECRET` and `JWT_REFRESH_SECRET` values (at least 32 characters) through the backend deployment environment.
