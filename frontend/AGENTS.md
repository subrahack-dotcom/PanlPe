<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## PanelPay structure
- Never use Lovable Cloud/Supabase. Hosting: frontend/ → Vercel, server/ → Railway, database Neon (`DATABASE_URL`), email Brevo. Why: the owner runs their own servers.
- Layout: two deployments. `server/` is a standalone Node REST API (`server/src/index.ts` + router `server/src/app.ts`, logic in `server/src/lib`, SQL in `server/migrations`), built with esbuild (`npm run build:server`); it must never import frontend code or TanStack. `frontend/src` holds screens only and reaches the API solely through `frontend/src/lib/api.ts` (`VITE_PANELPAY_API_URL`). Root `src`/`public` are symlinks for the Lovable dev server; don't replace them with srcDirectory. Why: the owner deploys frontend on Vercel and the API on Railway separately.
- Dashboard session is a bearer token in localStorage returned as `token` by `/api/auth/*`, not a cookie; dashboard routes allow only `PANELPAY_ALLOWED_ORIGINS`. Why: Vercel and Railway are different sites, so cookies would be third-party.
- Screens stay in `src/components/panelpay/*.jsx` and talk only to `src/lib/*-api.ts`, which call `apiCall()` and `unwrap()`. Why: the screens were imported as-is and expect thrown errors with a message.
- Dashboard API routes return `Result<T>` (`server/src/lib/errors.ts`) instead of throwing; helpers throw `ApiError`. Why: the real failure reason must reach the screen in production.
- All database access is in `server/src/lib/store.server.ts` through the Postgres pool; payment tables have RLS on and no browser grants. The caller must already hold the owner id from the session or `apiKeyOwner`. Why: these tables hold encrypted credentials and are written by API-key callers and the schedule.
- Merchant REST API is `/api/public/v1/*` in `server/src/app.ts`, authenticated by API key only, replying `{ data }` or `{ error, code }`. Why: merchants' bots call it from outside.
- Gmail is read with the small IMAP client in `server/src/lib/imap.server.ts` (runtime socket API, falling back to `node:tls`); do not add an IMAP package. Why: Node-only mail packages do not run after publishing.
- Every alert email is recorded once in `payment_alerts` (unique per mailbox UID and Message-ID) before it is acted on, read oldest-first by `last_uid` with no time window. FamApp emails name no order, so `decide()` confirms an order when a sender-verified "you received" email with a UTR arrived inside the window of exactly one open order of that exact amount on that mailbox's account (`orders.fampay_account_id`); shortly after expiry the order becomes `late_payment`; everything else waits in Needs review. Customers never enter a UTR. Why: automatic like FamGateway, but an ambiguous amount must never settle an order.
- Unambiguous amounts are enforced in the database: trigger `orders_hold_amount` refuses a second unpaid order of the same amount on one account (order creation then tries the next connected account, else `amount_busy`), and one `txn_ref` can settle only one order. Why: races must not create two orders one email could mean.
- Sender trust is `isTrustedSender` (`sender.ts`): allowlisted domain in `rules.js` plus Gmail's own topmost Authentication-Results DKIM/DMARC pass. Why: an IMAP `FROM` search matches display names and is spoofable.
- Mailbox reads go through `verifyOrdersSoon` (database-enforced gap, `MAIL_CHECK_SECONDS`), triggered by the payment page poll, `GET /orders/:id`, `POST /orders/verify` and the one-minute schedule. Why: near-instant confirmation without a long-lived connection, and no Gmail login storms.
- API keys are stored only as a SHA-256 hash plus hint and shown once. App passwords and webhook secrets are AES-GCM encrypted with `PANELPAY_ENCRYPTION_KEY` and never returned.
- Amounts are whole paise in the database; rules and limits live in `server/src/lib/rules.js`.
- `payment.captured` is sent only after `markOrderPaid` succeeds. Every attempt is logged with attempt number, status and response; a failed event stays in `webhook_retries` (leased by `claim_webhook_retries`, never deleted before it is delivered or out of retries) with the exact body, re-signed each send as HMAC of `timestamp.body`.
- Webhook destinations pass `blockedDestination` (DNS answers checked with `isPublicIp`) on add and before every send; redirects are never followed. Why: SSRF.
- Order status changes are guarded by a database trigger (paid is final), and the 5-account limit by a locking insert trigger. Why: races must not break either rule.
- Sign-in is own email + password (bearer session token) with 6-digit emailed codes for sign-up confirmation and password reset (`verifyOtp`); the emailed links keep working too; `AuthProvider` in `auth-state.jsx` is the only auth listener.
