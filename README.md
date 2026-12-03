# Hertzsoft CRM & Operations ERP

This repository contains Hertzsoft’s active CRM and operations ERP: a Next.js frontend, Express API, and MySQL database. The approved SRS remains the business source of truth. `Docs/implementation-plan.md` tracks the current code inventory and remaining work.

## Start here

1. Read `Docs/context.md`, `Docs/design.md`, and `Docs/implementation-plan.md`.
2. Review `Docs/database.md` and the backend migrations before changing database behavior.
3. Treat `Docs/structure.md` as a historical proposal; inspect existing code before editing.
4. Keep new work aligned with the approved SRS and remaining plan.

## Documentation

- `Docs/context.md`: product goals, single-operator model, scope and constraints.
- `Docs/design.md`: current architecture, security and workflows.
- `Docs/structure.md`: historical suggested structure; current folders differ.
- `Docs/database.md`: entities, relationships, constraints and implementation status.
- `Docs/database_schema.sql`: original MySQL Phase 1 schema; later tables are created by backend migrations.
- `Docs/api.md`: proposed API conventions and baseline endpoints.
- `Docs/implementation-plan.md`: implemented module inventory and remaining work.

Before production, configure MySQL, HTTPS, `CLIENT_URL`, and distinct random backend JWT secrets of at least 32 characters. Never commit real secrets or production data.
