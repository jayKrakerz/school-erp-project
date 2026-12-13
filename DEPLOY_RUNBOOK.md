# School ERP Deployment Runbook

`backend/server.py` is the only supported backend entry point. The legacy
`backend/flask_app.py` files remain for reference but are not run or deployed.

## Local Development

Requirements: Node.js 20+ and Python 3.10+.

```bash
npm ci
npm run server
npm run dev
```

The backend runs on `http://127.0.0.1:8081`. The frontend runs on Vite's
configured port `3001` and proxies `/api` and `/uploads/` to the backend. Set
`VITE_PROXY_TARGET` only when a different local backend URL is required.

Run the same backend checks used by CI:

```bash
python3 -m py_compile backend/server.py
python3 -c "import backend.server"
python3 -m unittest backend.tests.server_foundation_tests
npm run build
```

## Production: PythonAnywhere

One web app serves both the API and the built frontend. Data lives on its disk:

- `~/backend/data.json`: all records
- `~/backend/uploads/`: logos, photos, signatures and documents
- `~/backend/backups/auto-YYYYMMDD.json`: a copy of `data.json` from before each
  day's first change, last 7 kept
- `~/.env`: settings

### First deployment

1. Create a PythonAnywhere account, then Account > API token > Create token.
2. Put these in `.env` in this folder (it is git-ignored):

   ```
   PA_USERNAME=your-username
   PA_API_TOKEN=your-token
   SUPERADMIN_PRIMARY_EMAIL=you@example.com
   SUPERADMIN_DEFAULT_PASSWORD=a-long-password
   ```

   EU accounts also need `PA_API_HOST=eu.pythonanywhere.com`.
3. Run `./deploy-prod.sh`. It builds the app, creates the web app, writes the
   server's `.env` with a generated `SESSION_SECRET`, uploads everything, and
   fails unless `/api/health` answers.
4. Sign in as the super-admin and change the password from the sidebar.

Later deployments are the same command. They never touch data, uploads or the
server's `.env`.

### Automatic deployment

Add `PA_USERNAME`, `PA_API_TOKEN` and (first time) `SUPERADMIN_DEFAULT_PASSWORD`
as GitHub Actions secrets. Every push to `main` or `master` then tests and deploys.

### Server settings (`~/.env`)

- `SESSION_SECRET`: signs sessions. Changing it signs everyone out.
- `SUPERADMIN_PRIMARY_EMAIL`, `SUPERADMIN_DEFAULT_PASSWORD`: used only to create
  the first super-admin. There is no built-in password.
- `ALLOWED_DOMAINS`, `ALLOWED_ORIGINS`: the site's host and full address.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `PASSWORD_RESET_BASE_URL`:
  password reset by email. Without SMTP the app tells people to ask their admin.
- `AT_USERNAME`/`AT_API_KEY`, `ARKESEL_API_KEY`, `HUBTEL_*`: SMS.

Reload the web app after editing.

### Free plan upkeep

- Log in and extend the web app every month, or it stops.
- Only allow-listed sites can be reached: check your SMS and email provider on
  https://www.pythonanywhere.com/whitelist/
- Every week: Settings > General > Download Backup, and keep the file elsewhere.
  A super-admin's download contains every school and can restore the system.

### Restore

1. Unzip a super-admin backup.
2. On the Files tab, replace `~/backend/data.json` and `~/backend/uploads/`.
3. Delete `~/backend/data.json.corrupt-state` if it exists, then reload.

To undo a bad day, copy an `auto-*.json` over `data.json` and reload.

## Vercel

Not needed. While the old Vercel project is still connected, `vercel.json` proxies
it to PythonAnywhere, and its build fails if that backend is down.

## Rollback

Run `git revert <commit>` and deploy again.
