# Usage statistics with Matomo

Decided on 2026-12-30. **Live since 2026-12-30** on www.medsyntax.org and on GitHub Pages: Matomo is installed, and its address and site IDs are in `site/scripts/infra/usage.js`. The MedSyntax Framework is not counted yet: its [pull request](#the-medsyntax-framework) is not merged.

We count visits and a few actions in our own Matomo Community Edition, without cookies and with an opt-out.

| Website in Matomo | Site ID | Address | Counted by |
|---|---|---|---|
| MedSyntax | 1 | https://www.medsyntax.org/ | `usage.js`: the EDITOR and the WORKSPACE |
| MedSyntaxMulti | 2 | https://tedoutlook.github.io/medsyntaxqa/workspace/ | `usage.js`: the WORKSPACE, and the EDITOR one level up |
| MedSyntax Framework | 3 | https://mrgtverleg-lgtm.github.io/MedsyntaxQA/framework/ | its own repository, once its pull request is merged ([below](#the-medsyntax-framework)) |

## Decisions

- **Never a query, a title or a link.** They are in the page's address (after the `#`, in the query string of older links, and always in the query string of the Framework, `?s=…`), and the title is in `document.title`. So only fixed texts are sent.
- **No `matomo.js`.** It reports the page's address by default. We call Matomo's [HTTP Tracking API](https://developer.matomo.org/api-reference/tracking-api) and decide each field ourselves. The price: unique visitors are approximate, time on page isn't reliable, and links to other sites aren't counted.
- **Actions** count what was pressed, not whether it succeeded. EDITOR: copy query, copy link, demo. WORKSPACE: add query, copy query, copy full query, choose database (not which), export, import.
- **Items of the WORKSPACE are no visits**, and what is pressed inside them isn't counted.
- **Nothing is sent** from an address that isn't in the list (local servers, tests, other copies), after an opt-out, or with Do Not Track or Global Privacy Control on.
- **The opt-out** is on `site/privacy.html`, kept in `localStorage`, so per browser and per address.
- **Matomo is in a folder, `www.medsyntax.org/matomo/`.** The service worker leaves it alone. The browser treats Matomo and MedSyntax as one site, so a security hole in one can reach the other: keep Matomo updated, and use two-factor login.
- **Way out:** empty `matomo` in `usage.js` and publish.

## Install Matomo (by hand)

- [ ] The hosting of www.medsyntax.org has HTTPS, PHP 8.1 or newer, and MySQL 8.0 or MariaDB 10.6 or newer (Matomo 6; [requirements](https://matomo.org/faq/on-premise/matomo-requirements/))
- [x] Matomo is installed in `matomo/`
- [x] Two-factor login: postponed, not on yet (Ted's decision, 2026-12-30)
- [ ] Uploads of the site never mirror or clean up the web folder: that would delete `matomo/`
- [x] Three websites: `https://www.medsyntax.org/` (also `https://medsyntax.org/`, which doesn't redirect), `https://tedoutlook.github.io/medsyntaxqa/` and `https://mrgtverleg-lgtm.github.io/MedsyntaxQA/framework/`
- [x] Privacy settings: 2 or 3 bytes of the IP address masked, and raw data deleted after 6 months, as `site/privacy.html` says
- [ ] The scheduled report task (cron)

## Before it went live

- [x] **Legal check** on counting without asking consent: done, as Ted confirmed on 2026-12-30
- [x] The text of `site/privacy.html` is approved: who is responsible, the contact, the 6 months, the three sites. Corrected on 2026-12-30: older links (`?query=…`) and the Framework's (`?s=…`) do reach the web server, so its logs can hold them
- [x] `matomo` and the site IDs are filled in, in `usage.js`
- [x] A test visit shows up in the real Matomo (2026-12-30, from a local copy of the EDITOR), so requests in `no-cors` mode need no setting. How Matomo recognises a returning visitor without an ID is not documented
- [x] Matomo's visit log has no trace of a query after opening an older `?query=…` link and a WORKSPACE with several items (2026-12-30, on www.medsyntax.org)

## The MedSyntax Framework

Its code is in `mrgtverleg-lgtm/MedsyntaxQA`, on the branch `Medsyntax-Framework`. The change is a pull request from our fork `tedoutlook/medsyntax-framework`: https://github.com/mrgtverleg-lgtm/MedsyntaxQA/pull/2. It counts visits only (site ID 3), with an opt-out in the footer. It is ready for review since 2026-12-30: `site/privacy.html`, which its footer links to, is online, and the legal check is done. What is left is the agreement of its owner, mrgtverleg-lgtm. Merging it starts the counting.

**Never use Matomo's own tracking code there:** the Framework keeps the whole search in its address (`?s=…`), and that code would store it.
