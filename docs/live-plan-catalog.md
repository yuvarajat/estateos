# Live plan catalogue

The homepage loads `GET https://garudanbackend.yuvathy.in/api/v1/public/plans` once on entry. Only active saved plans are shown. Trial days, resource limits, plan names, enabled features and public pricing come from that snapshot. Cards, mobile selector, trial FAQ and structured-data offers update together.

Zero means zero capacity; `-1` means unlimited. Missing values are not replaced with the original 14/30-day or 25/100-property seed copy. API values are inserted as text, never as HTML.

Per-user catalogue terms are annual. Essential's saved public billing settings override checkout prices; monthly billing is displayed only when globally enabled. Company-specific negotiated offers and purchased seats are not public. The page labels a checkout minimum separately when it differs from the catalogue minimum.

## Caching and failure behavior

The backend uses a one-minute in-process cache and coalesces simultaneous requests. Browser/CDN copies must revalidate on a new request, so cache durations do not stack. Saved plan or global billing-setting changes invalidate the in-process cache immediately on that server process. Refreshing the page or using “Refresh plan details” reads current API data subject to this bounded cache.

There is no interval/polling or scheduled database work. A persisted back/forward navigation may revalidate after a minute. On a failed fetch, rendered numeric claims and SEO offers are removed; visitors can contact the team or retry. Without JavaScript, the HTML makes no numeric plan promises and retains the contact CTA.

## Deployment order

This change spans `yuvarajat/garudan` (public API) and `yuvarajat/estateos` (this landing page). Deploy the backend endpoint first, then publish these static assets. No database migration, API key, sending credential, DNS change or paid service is required. The admin plan API remains authenticated.

This repository has no build step or runtime package dependency. Run `npm test` with Node 20+ and check `node --check plan-catalog.js`, `node --check pricing-deck.js` and `node --check main.js`. Test responsive card selection and the billing toggle after catalogue load and after retry. GitHub Pages must serve `plan-catalog.js` alongside the existing scripts.
