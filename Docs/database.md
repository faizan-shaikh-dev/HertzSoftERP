# Database Design — MySQL (phpMyAdmin)

## Design principles
- MySQL (managed via phpMyAdmin / InnoDB engine) is used for linked CRM records.
- Use UUID primary keys (`CHAR(36) DEFAULT (UUID())`); never use display names as identifiers.
- Store timestamps in `TIMESTAMP` / `DATETIME` and normalize phone numbers for duplicate checks.
- Use `DECIMAL(12,2)` for money amounts; never floating-point types for currency.
- Use foreign keys, unique constraints, and indexes with InnoDB engine.
- Use archive/soft-delete for linked records; do not casually cascade-delete business history.
- The included `database_schema.sql` is the original Phase 1 starter schema for MySQL/phpMyAdmin, not the full current schema.

## Current entities and implementation status
The schema evolves through SQL setup scripts and backend migrations. MySQL is the sole supported database (`mysql2`); PostgreSQL is not configured.

Core CRM entities are `users`, `roles`, `user_roles`, `leads`, `follow_ups`, `clients`, `onboarding_items`, `tasks`, and `audit_logs`. The current operating model uses one Administrator account; roles remain in the schema for compatibility, but the application does not currently operate separate staff accounts.

Later modules currently present in backend code include:
- Delivery: `projects`, `project_subprojects`, `project_modules`, and `project_activities`.
- Commercial: `quotations`, `quotation_items`, invoice numbers, `payments`, and receipts.
- Renewals: `domain_hosting_records` and `maintenance_alert_logs`.
- Internal operations: `employees` and `certificates`.

Not every planned table or workflow exists. Use the live migration files and route inventory as well as this document when investigating actual schema state.

## Phase 1 entities (planned baseline)
### users
Login identity, name, email, password hash, active status and timestamps.

### roles
Named role records such as Administrator, Sales, Project Manager, Finance and HR.

### user_roles
Role mapping retained in the schema. Current account setup assigns the sole operator the Administrator role.

### leads
Lead identity, contact details, requirement, status, assigned owner, priority, source, budget, expected decision date, domain/hosting availability, notes, lost/on-hold reasons, creator and timestamps.

Required SRS fields: automatic Lead ID, name, phone, requirement, status and assigned employee. Additional fields are optional unless confirmed by the business.

### follow_ups
Belongs to a lead; records scheduled date/time, type, outcome, notes, owner, next follow-up and completion state.

### clients
Created manually or from a Won lead. Contains client/contact/billing details, onboarding status and notes. Preserve `converted_from_lead_id` and the original lead.

### onboarding_items
Checklist items associated with a client, with status, owner and due date as appropriate.

### tasks
Basic personal to-do/calendar items for Phase 1. Project-specific tasks can be extended in Phase 2.

### audit_logs
Records important actions, actor, entity type/id, action, timestamp and minimal change metadata. Never record passwords/tokens.

## Planned or incomplete entities
- `projects`, `project_members`, `milestones`, `project_tasks`
- `change_requests`, `quotations`, `quotation_items`, `quotation_versions`
- `invoices`, `invoice_items`, `payments`, `receipts`, `expenses`
- `maintenance_contracts`, `subscriptions`
- `employees`, `interns`, `document_templates`, `generated_documents`
- `tools`, `notifications`, `settings`

The following later-phase records are implemented in the current code: projects/sub-projects/modules, quotations/line items, payments/receipts, domain and hosting renewals, employees/interns, and certificates. Tasks, change requests, expenses, and tools remain planned or incomplete.

## Main relationships
```text
users ──< leads (assigned owner)
users ──< follow_ups (owner/creator)
leads ──< follow_ups
leads ──0..1 clients (conversion link)
clients ──< onboarding_items
users ──< tasks
users ──< audit_logs
```

Later:
```text
clients ──< projects ──< tasks/milestones
projects ──< quotations ──< quotation_items
clients/projects ──< invoices ──< invoice_items
invoices ──< payments ──0..1 receipts
clients ──< subscriptions/maintenance_contracts
```

## Important constraints
- Lead statuses: New, Contacted, Qualified, Quotation Sent, Negotiation, Won, Lost, On Hold.
- Lost requires a reason.
- On Hold requires a reason; revisit date is optional.
- Lead owner must be an active user.
- Duplicate phone numbers should trigger a warning, not an automatic merge or silent rejection.
- A lead can be converted only once.
- Archive records rather than deleting linked business records.
- Store money amounts in decimal fields and calculate balances server-side.
- Keep quotation, invoice, payment and receipt separate.
- Use transactions for lead conversion and financial operations.

## Indexing
Initial useful indexes include leads by status, owner and follow-up date; normalized phone; clients by phone/name/company; and foreign-key columns. Add indexes based on actual query plans and observed usage.
