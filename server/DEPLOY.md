# PanelPay API — Railway

1. Create a Railway service from this repository and set **Root Directory** to `server`.
2. Railway reads `railway.json` in this directory. It runs `npm run build`, then `npm run migrate` before deployment, and starts with `npm start`.
3. The health check is `/api/public/health`.
4. Add the variables from `.env.example`. Required: `DATABASE_URL`, `PANELPAY_ENCRYPTION_KEY`, and `PANELPAY_WORKER_SECRET`.
5. Set `PANELPAY_APP_URL` to the deployed Vercel origin and include that exact origin in `PANELPAY_ALLOWED_ORIGINS`.

The browser calls this service directly through `VITE_PANELPAY_API_URL` configured in Vercel. Never put database, Brevo, encryption, or worker secrets in frontend environment variables.
