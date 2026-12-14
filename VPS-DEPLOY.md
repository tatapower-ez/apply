# VPS deployment (`powerez.in/com`)

This deployment serves the static frontend at `https://powerez.in/com/` and the Node
API at `https://powerez.in/com/api/`. The archive contains the compiled frontend
under `frontend/`, backend source under `backend/`, and the SQL schema at
`backend/mysql-schema.sql`.

## Important credential safety

Credentials previously pasted into chat should be considered exposed. Rotate the
MySQL password, SMTP2GO SMTP password, and SMTP2GO API key before deploying. The API
key is not used by this project's SMTP integration; Nodemailer authenticates with
the SMTP username and SMTP password. Never put passwords, the API key, Supabase
service-role key, or webhook secret in this archive, a frontend variable, or a
public web directory.

## 1. Create the tables in phpMyAdmin

1. Select the existing `tata_power` database.
2. Open **Import**, select `backend/mysql-schema.sql`, and run the import.
3. Keep the existing fee row with ID `ev_application_processing_fee_v1`, or add
   an active row with that ID. Populate its real amount (in paise), currency,
   payee name, UPI VPA, purpose, refund policy and tax note. The schema deliberately
   does not invent the fee or payee UPI ID and does not overwrite existing fee data.
4. Ensure the `tata_ez` MySQL account has privileges on `tata_power` from the VPS
   host. Do not expose MySQL port 3306 to the public internet.

## 2. Upload the archive

Extract the ZIP on the VPS. Copy the contents of `frontend/` into the domain's
`com/` document-root directory (for example `/var/www/powerez.in/com/`). Keep the
`backend/` directory outside the public document root (for example
`/opt/ez-apply/backend/`).

Install Node.js 22.12 or newer and install the backend dependencies:

```sh
cd /opt/ez-apply/backend
npm ci --omit=dev
```

## 3. Configure private backend environment

Copy `backend/.env.example` to a root-readable file outside the ZIP and outside the
web root, for example `/etc/ez-apply/backend.env`. Keep these deployment settings:

```dotenv
NODE_ENV=production
HOST=127.0.0.1
PORT=3001
API_BASE_PATH=/com
CORS_ORIGINS=https://powerez.in

MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_DATABASE=tata_power
MYSQL_USER=tata_ez
ACTIVE_FEE_ID=ev_application_processing_fee_v1

PUBLIC_FRONTEND_URL=https://powerez.in/com
SMTP_HOST=mail-eu.smtp2go.com
SMTP_PORT=2525
SMTP_USER=tata@powerez.in
MAIL_FROM=no-reply@powerez.in
SUPPORT_EMAIL=tata@powerez.in
```

Set fresh values for `MYSQL_PASSWORD`, `SMTP_PASS`, `SUPABASE_URL`,
`SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and
`PAYMENT_WEBHOOK_SECRET` in that private environment file. The SMTP2GO sender
address must be verified with SMTP2GO. `SMTP_PASS` is the SMTP password, not the
SMTP2GO API key. Keep the API key out of the application unless you separately
build an API-based SMTP2GO integration.

The administrator endpoints require the Supabase project URL, publishable key and
service-role key. The service-role key stays server-side. Generate a new long,
random webhook secret and configure the payment provider to sign webhook bodies
with that same secret.

Restrict the environment file:

```sh
sudo chown root:root /etc/ez-apply/backend.env
sudo chmod 600 /etc/ez-apply/backend.env
```

## 4. Configure Nginx

Merge the following locations into the HTTPS `powerez.in` server block, changing
the document root as needed. The API proxy preserves `/com` because the Node API
uses `API_BASE_PATH=/com`.

```nginx
location = /com {
    return 301 /com/;
}

location = /com/health {
    proxy_pass http://127.0.0.1:3001;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

location ^~ /com/api/ {
    proxy_pass http://127.0.0.1:3001;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

location ^~ /com/ {
    root /var/www/powerez.in;
    try_files $uri $uri/ /com/index.html;
}
```

The longer `/com/api/` location takes priority over the static frontend location.
Keep TLS enabled and permit the payment provider to reach the webhook over HTTPS.

For Apache, the static bundle includes `.htaccess` for the `/com/` SPA fallback.
The API still needs a server-level reverse proxy with `mod_proxy` and
`mod_proxy_http`; configure these in the HTTPS virtual host:

```apache
ProxyPreserveHost On
ProxyPass /com/api/ http://127.0.0.1:3001/com/api/
ProxyPassReverse /com/api/ http://127.0.0.1:3001/com/api/
ProxyPass /com/health http://127.0.0.1:3001/com/health
ProxyPassReverse /com/health http://127.0.0.1:3001/com/health
```

Keep the API proxy ahead of static route rewriting. Do not expose port 3001 publicly.

## 5. Run the API with systemd

Create `/etc/systemd/system/ez-apply-api.service`, replacing the service account,
backend path and Node executable to match the VPS:

```ini
[Unit]
Description=EV application API
After=network.target

[Service]
Type=simple
User=ez-apply
WorkingDirectory=/opt/ez-apply/backend
EnvironmentFile=/etc/ez-apply/backend.env
ExecStart=/usr/bin/node server.mjs
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

Then enable and start it:

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now ez-apply-api
sudo systemctl status ez-apply-api
```

## 6. Build / update the frontend

The included `frontend/` directory is already built for `/com/`. For a later source
build, use the root `package-lock.json` and frontend source, and set:

```sh
npm ci
export VITE_BASE_PATH=/com/
export VITE_API_BASE_URL=/com
export VITE_SUPABASE_URL="https://<project-id>.supabase.co"
export VITE_SUPABASE_PUBLISHABLE_KEY="<public-publishable-key>"
npm run build
```

Only the Supabase URL and publishable key are public frontend settings. Never use
the service-role key, database password, SMTP credentials, SMTP2GO API key, or
webhook secret in `VITE_*` variables.

## 7. Verify

- Visit `https://powerez.in/com/`, then test a nested route such as
  `https://powerez.in/com/admin` to verify SPA fallback.
- Visit `https://powerez.in/com/health`. It should report a connected database;
  the overall status is `ok` after SMTP and Supabase admin credentials are set.
- The fee endpoint is `https://powerez.in/com/api/application/fee`.
- Configure the payment webhook URL as
  `https://powerez.in/com/api/public/payments/webhook`.
- Use the **Prefer paper?** action to open a reference-specific payment page. After the backend confirms payment, the blank EVCI-01 PDF downloads automatically with the logo in the first-page header and as a 25%-opacity watermark; a manual download is also available on the paid confirmation page.
- Check API logs with `sudo journalctl -u ez-apply-api -f`.
