# Hertzsoft ERP VPS Deployment

This repository runs as two Node.js applications and uses MySQL. Use the checked-in `.env.example` files as key lists only; create real environment variables on the VPS and never commit secret values.

## Services

- Backend: `cd Backend && npm ci && npm start` (default port `5000`).
- Frontend: `cd frontend && npm ci && npm run build && npm start` (Next.js default port `3000`).
- Database: MySQL, reachable only by the backend. phpMyAdmin is an administration UI, not the database service itself.

Use a process manager such as systemd or PM2 to restart both Node processes after reboot. Run the frontend build after setting `NEXT_PUBLIC_API_URL`; Next.js embeds this public URL at build time.

## Environment setup

1. Copy `Backend/.env.example` to a private `Backend/.env` on the server, or enter those variables in the process manager. Replace every example value.
2. Create a dedicated MySQL user for this ERP and grant access only to the application database. Do not use the MySQL root account.
3. Generate distinct random `JWT_SECRET` and `JWT_REFRESH_SECRET` values, each at least 32 characters. Keep SMTP and database passwords private as well.
4. Set `NODE_ENV=production`, `CLIENT_URL` to the exact HTTPS frontend origin, and `TRUST_PROXY_HOPS=1` when one Nginx reverse proxy sits in front of Express. `CLIENT_URLS` can contain comma-separated additional approved frontend origins.
5. Set `NEXT_PUBLIC_API_URL` before building the frontend. Use `https://erp.your-domain.tld/api` when Nginx proxies `/api` to the backend on the same origin, or set the full HTTPS API origin ending in `/api` when using a separate API subdomain.
6. Configure SMTP variables only if password reset links, HR-document email, or domain-renewal email should be sent.

The backend refuses to start without valid JWT secrets or a reachable configured database. `/health` checks both the process and its MySQL connection and returns HTTP 503 if the database is unavailable.

## Reverse proxy and network

- Terminate HTTPS at Nginx (or an equivalent reverse proxy) and proxy the frontend to `127.0.0.1:3000` and backend API paths to `127.0.0.1:5000`.
- Keep ports `3000`, `5000`, and `3306` closed to the public internet; expose only HTTPS (and SSH restricted to administrators).
- Set `CLIENT_URL` to the browser-visible origin, not an internal localhost address. The backend uses it for CORS and password-reset links.
- The backend trusts one proxy hop by default in production. Change `TRUST_PROXY_HOPS` only to match the real proxy chain.

## Data safety and operations

- Back up the MySQL database and any uploaded/generated files stored on disk, encrypt backups, and rehearse restoring them before relying on production data.
- Persist any application upload directory on VPS storage; do not rely on temporary container filesystems.
- Monitor application logs and `/health`, and configure automatic OS security updates and TLS certificate renewal.
- Run schema migrations during deployment with a database user that has the required migration privileges, then verify login, lead/client creation, estimate/invoice, payment/receipt, HR document preview, and email delivery using non-production records.

## Local development

Use the ignored local `Backend/.env` and `frontend/.env.local` files. The frontend defaults to `http://localhost:5000/api` only in development; production builds use `/api` unless `NEXT_PUBLIC_API_URL` is set.
