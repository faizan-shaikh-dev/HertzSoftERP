# Implementation Status and Remaining Plan

This repository is an active ERP implementation, not a Phase 1 skeleton. The original SRS remains the business source of truth; this document tracks the code that exists and work that remains. Presence of a route or screen does not by itself mean every business acceptance criterion is complete.

## Implemented module areas

- **Access:** login, one-time initial Administrator registration, JWT access/refresh, protected backend routes, and browser page redirects.
- **CRM:** dashboard, leads, follow-ups/reminders, lead conversion, clients.
- **Delivery:** projects, sub-projects, modules, status/activity history.
- **Commercial:** quotations and versions, invoice numbering/conversion, payment recording and receipts.
- **Renewals:** domain/hosting records, expiry reminders and notifications.
- **Internal operations:** employee/intern records, certificate/document generation, preview and public serial verification.

The frontend routes are in `frontend/src/app`; backend API route modules are in `Backend/src/modules`. This list is a code inventory, not a certification that every screen is production-ready.

## Data integrity and access rules

- The current deployment model has one operator using the Administrator account. Public registration is closed after the first account is created.
- Backend endpoints require JWT authentication; sensitive employee, payment, and certificate-preview actions also require Administrator. The Next.js proxy redirects page requests without a token but does not replace API authorization.
- Lead-to-client conversion and multi-row project, quotation, and payment writes use database transactions where partial writes would leave inconsistent records.
- Only Won leads can be converted, and a lead row is locked while conversion runs to prevent duplicate clients.
- Keep quotations, invoices, payments and receipts distinct. Preserve audit and financial history.
- Backend requires independent random `JWT_SECRET` and `JWT_REFRESH_SECRET` values of at least 32 characters. Set these in the deployment environment; do not commit real values.

## Remaining planned work

1. Add and complete basic to-do/calendar workflows.
2. Complete client archiving and onboarding checklist workflows.
3. Add project milestones/tasks and change requests with recorded approval details.
4. Add expense tracking and any remaining invoice/receipt behaviors from the approved SRS.
5. Add tools register, expanded reporting and settings where still required.
6. Review all hard-delete paths for linked business history and replace with archive behavior where appropriate.
7. Complete production deployment, backup/restore rehearsal, monitoring and operational documentation.

## Before production

- Generate and configure distinct JWT secrets, each at least 32 characters.
- Configure MySQL credentials, `CLIENT_URL`, HTTPS and production logging.
- Confirm invoice/tax rules and numbering with the business.
- Review database migration order against the target database.
- Verify authorization for each API module and run the project’s documented checks.
- Rehearse database and document restore before storing production records.
