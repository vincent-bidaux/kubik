# Kubik API (`kallax-api`)

Cloudflare Worker for Kubik accounts (email + 6-digit code) and project sync.
(The Worker and D1 database keep their historical `kallax-*` names.)

- Routes: `kubik.abpq.cc/api/*` (same origin as the Pages app) and `kallax.abpq.cc/api/*` (old host, during the transition)
- Vars: `APP_ORIGIN` = `https://kubik.abpq.cc` (comma-separated list allowed; the first one is the link in e-mails), `ALT_ORIGINS` = `https://kallax.abpq.cc` (extra origins accepted by the Origin/CSRF check). Loopback origins (`http://localhost:*`, `127.0.0.1`, `[::1]`) are always accepted for local dev.
- E-mail: sender name `Kubik`, subject `Votre code Kubik : 123456` / `Your Kubik code: 123456`
- D1: `kallax-db` (schema in `schema.sql`)
- Email: Cloudflare Email Service `send_email` binding, sender `noreply@abpq.cc`
- Session: random token in an HttpOnly / Secure / SameSite=Lax cookie (`kd_session`, 90 days), only its SHA-256 is stored
- Codes: 6 digits, stored hashed, 10 min, 5 attempts; rate limits 1/30 s and 5/h per email, 20/h per IP

Deploy: `npx wrangler deploy` from this folder.
