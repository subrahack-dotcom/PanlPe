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

## PanelPay frontend
- Backend is the owner's external server (VITE_PANELPAY_API_URL); this project holds only the frontend. Why: user deploys their own server and asked for UI-only changes.
- Visual tweaks go in the "UI polish layer" at the end of src/styles.css. Why: keeps original styles intact and changes easy to review.
- The signed-in user is cached per session token in auth-client.ts so page changes skip /api/auth/me. Why: avoid a server round trip per click.
- Media (logos, icons, favicons, images) stays as real files in src/assets or public with direct imports; never .asset.json/CDN pointers. Why: owner pushes to their own Git repo and needs every file there.
- Guest-only routes (/, /welcome, /login, /register, /auth, password pages) use ssr:false + beforeLoad redirect. Why: the session token lives in localStorage, so the server cannot tell a signed-in user and would render the page.
