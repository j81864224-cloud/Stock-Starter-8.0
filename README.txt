LIVE YAHOO FINANCE STOCK SCREENER (NO-EDIT ZIP)
--------------------------------------------------
This ZIP is ready to upload to GitHub Pages and publish immediately. It fetches live Yahoo Finance data
through a public CORS proxy (api.allorigins.win) so no server or Cloudflare Worker is required.

Files included:
- index.html
- main.js
- README.txt

How to use:
1. Create a new GitHub repository (public).
2. Upload the ZIP contents (or drag the ZIP into the repo upload area) into the repository root.
3. In the repo Settings -> Pages, set Source to the main branch and root folder, Save.
4. Visit the GitHub Pages URL: https://your-username.github.io/your-repo-name/
5. Click "Refresh prices" on the page to load live Yahoo data.

Caveats:
- Public proxies may be rate-limited or occasionally slow/unavailable. For production reliability, deploy the Cloudflare Worker version instead.
- The site shows US large-caps, small-caps, and a few ETFs by default. You can edit main.js locally to change the watchlist if desired.
