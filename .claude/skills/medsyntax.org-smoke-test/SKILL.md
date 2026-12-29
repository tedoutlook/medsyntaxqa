---
name: _medsyntax.org-smoke-test
description: Run the smoke test of the published EDITOR on www.medsyntax.org in all browsers, and explain any failure.
argument-hint: "[another address, default https://www.medsyntax.org]"
disable-model-invocation: true
---

Address to test, from the user: `$ARGUMENTS`. If empty, `https://www.medsyntax.org`.

Run from the repo root, with `<address>` replaced:

```bash
SMOKE_URL="<address>" npm run smoke
```

It runs `playwright/smoke.spec.ts` in Chromium, Firefox and WebKit, in under a minute. A failed run is retried once.

Then report:

- The result per browser: passed, flaky (passed only on the retry) or failed.
- The commit the site runs (printed as `runs commit:`), its date and subject (`git log -1 --format='%h %cd %s' --date=short <commit>`), and how many commits `HEAD` has since then (`git rev-list --count <commit>..HEAD`). If git doesn't know it, say so. A difference is not a failure.
- For each failure or flaky run: the step that failed, the errors and failed requests, and the likely cause. A missing file right after an upload usually means the upload is not complete. An address that doesn't answer at all is the server or the network, not the site.

Don't change the test or the site to make it pass, and don't upload anything.
