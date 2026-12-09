# PanelPay frontend — Vercel

1. Import the repository into Vercel.
2. Set **Root Directory** to `frontend`.
3. Keep the project settings' build and install commands on the values in `vercel.json` (`npm install` and `npm run build`).
4. Add `VITE_PANELPAY_API_URL` with the public Railway API origin, without a trailing slash.
5. Deploy. The Vite/TanStack Start build uses the Vercel Nitro preset configured in `vite.config.ts`.

Only public frontend configuration belongs in Vercel. Keep database credentials, Brevo keys, encryption keys, and worker secrets in Railway.
