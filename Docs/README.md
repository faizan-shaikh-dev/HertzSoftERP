# Hertzsoft ERP Documentation

Documentation for the active Hertzsoft CRM and operations ERP. The approved SRS remains the business source of truth. `implementation-plan.md` tracks the existing code and remaining work.

## Recommended reading order

1. `context.md` for the current single-operator model and scope.
2. `design.md` for architecture, security and workflows.
3. `implementation-plan.md` for the implemented module inventory and remaining work.
4. `database.md` and backend migration files before changing persistence.

## Documents

- `context.md`: product goals, operating model, scope and constraints.
- `design.md`: current architecture, security and key workflows.
- `structure.md`: historical suggested structure; the existing repository differs.
- `database.md`: entities, relationships, constraints and implementation status.
- `database_schema.sql`: original MySQL Phase 1 schema; later tables are created by backend migrations.
- `api.md`: proposed API conventions and baseline endpoints.
- `implementation-plan.md`: implemented module inventory and remaining work.

Confirm hosting, tax/invoice rules, and backup retention with Hertzsoft before production deployment.
