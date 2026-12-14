# EV Infrastructure Applications

Application intake and UPI payment frontend with a separate MySQL API for VPS hosting.
See [VPS-DEPLOY.md](./VPS-DEPLOY.md) for the ready-to-upload `/com` deployment bundle,
phpMyAdmin schema, and VPS setup instructions.

## Architecture

- The frontend is a static TanStack application deployed under `/com/`.
- The API runs on the VPS at `https://powerez.in/com/api`; the reverse proxy sends API requests to the private Node listener.
- Submitting an online or paper application opens its reference-specific payment page. Once the API confirms payment, the paper-application flow automatically downloads a blank EVCI-01 PDF with the Tata Power logo in the first-page header and a 25%-opacity logo watermark; a manual PDF download remains available as a fallback.
- `fees`, `applications`, and `payment_events` are read and written only by the API using MySQL.
- Administrator login remains on the existing Supabase Auth project. Admin authorization is checked server-side against `user_roles`; Supabase service-role, SMTP, and MySQL credentials never enter the frontend bundle.
- SMTP2GO sends the “Submission Successful” message after an administrator or a valid signed payment webhook confirms payment. Pending confirmation messages are retried from the API outbox.

The MySQL tables must match the existing application contract and use InnoDB. `fees` needs a string primary key, `amount_paise`, `currency`, `payee_name`, `upi_vpa`, `purpose`, `refund_policy`, `tax_note`, `active`, and `created_at`. `applications` needs a string primary key `reference`, JSON `data`, nullable `applicant_email`, `status`, `fee_id` referencing `fees.id`, `amount_paise`, `currency`, nullable `gateway_txn_id`, nullable `receipt_reference`, nullable `paid_at`, and `created_at`. `payment_events` needs a string primary key `id`, nullable `application_reference`, JSON `payload`, and `received_at`. `applications.data` and `payment_events.payload` must be native MySQL JSON columns; the API uses JSON functions to maintain its retryable email outbox in `payment_events`. Keep the existing active fee row and its fee ID.

## Local development

Requirements: Node.js 22.12 or newer and access to a MySQL database with the tables above.

1. Install frontend packages with `npm ci`.
2. Copy `backend/.env.example` to `backend/.env` (PowerShell: `Copy-Item backend\.env.example backend\.env`).
3. For local development, set `NODE_ENV=development`, clear `API_BASE_PATH`, set `CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173`, and set `PUBLIC_FRONTEND_URL=http://localhost:5173`. Fill in local MySQL, Supabase server credentials, SMTP2GO SMTP credentials and a verified sender. Do not commit this file.
4. Install API packages with `npm ci --prefix backend`.
5. In one terminal run `npm run dev:backend`; in another run `npm run dev`.
6. Open the Vite URL (normally `http://localhost:5173`). The local Vite proxy forwards `/api` calls to `http://127.0.0.1:3001`.

If MySQL is not exposed publicly, use an SSH tunnel from the development computer instead of opening port 3306: `ssh -L 3307:127.0.0.1:3306 <vps-user>@powerez.in`, then set the local API's `MYSQL_HOST=127.0.0.1` and `MYSQL_PORT=3307`.

Run checks with `npm test` and `npm run test:backend`. The backend health endpoint is `/health`; it reports a degraded status until SMTP and administrator authorization are configured, and separately indicates whether the payment webhook secret is present.

Payment status is never trusted from the applicant's browser. The payment page waits for a valid signed provider webhook or an authorized administrator confirmation before enabling the PDF download.

## SMTP2GO

Use the provided SMTP host `mail-eu.smtp2go.com` and port `2525` (STARTTLS). Configure the SMTP2GO SMTP username/password and a sender address verified in SMTP2GO:

- `SMTP_USER` and `SMTP_PASS`: private SMTP2GO SMTP credentials. The SMTP transport authenticates with these; the separate SMTP2GO API key is not used by this SMTP integration.
- `MAIL_FROM`: verified no-reply sender address.
- `MAIL_FROM_NAME`: displayed sender name, for example `EV Infrastructure Applications`.
- `SUPPORT_EMAIL`: support contact rendered in the template.

Ports `587`, `8025`, `80`, or `25` can also use TLS; ports `465`, `8465`, or `443` use implicit SSL. Set `SMTP_PORT` to the chosen port. The template is `backend/template/application-received-email.html`. Placeholders such as `{username}`, `{reference_number}`, `{response_timeframe}`, `{application_status_url}`, and `{support_email}` are escaped and filled by the API before sending.

## GitHub Pages frontend deployment

1. Push the repository to GitHub and select **Settings → Pages → GitHub Actions**.
2. Set the following GitHub repository **Variables**:
   - `VITE_API_BASE_URL`: `https://powerez.in/com`
   - `VITE_BASE_PATH`: `/` for a custom domain, or `/<repository-name>/` for a project Pages URL.
   - `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`: existing public sign-in configuration.
3. Ensure the workflow branch in `.github/workflows/deploy-frontend.yml` matches the branch you deploy.
4. Push to that branch. The workflow builds a static frontend and deploys it to Pages.
5. Add the exact Pages origin (for example `https://<account>.github.io`) to the VPS `CORS_ORIGINS`. If using a custom frontend domain, add that origin too.

Only public Supabase configuration and the API URL belong in GitHub Variables. Never place MySQL credentials, `SUPABASE_SERVICE_ROLE_KEY`, SMTP credentials, or `PAYMENT_WEBHOOK_SECRET` in `VITE_*` variables.

## VPS deployment

The static frontend is built for `/com/` and the API is served at `/com/api/`.
Follow [VPS-DEPLOY.md](./VPS-DEPLOY.md) for phpMyAdmin table setup, secure environment
configuration, reverse proxy and service setup, and deployment verification. A payment
is never marked paid from the applicant's browser.
