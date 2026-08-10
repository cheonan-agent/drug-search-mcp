# OpenAI Apps Directory Submission Draft

> This is a submission-workflow draft, not a privacy policy, legal advice, or
> final legal text. The service owner or qualified counsel must author and
> approve the published privacy policy and terms before submission.

## App identity

- **Name:** Korea Drug Info
- **MCP endpoint:** `https://drug-search-mcp.condev.workers.dev/mcp`
- **Privacy policy:** `https://drug-search-mcp.condev.workers.dev/privacy`
- **Terms:** `https://drug-search-mcp.condev.workers.dev/terms`
- **Support:** `https://drug-search-mcp.condev.workers.dev/support`
- **Logo:** `assets/korea-drug-info-logo.png` (submission asset), with `assets/korea-drug-info-logo.svg` as the editable source.
- **Demo video:** `assets/korea-drug-info-demo.mp4` (submission asset); after publication, use `https://raw.githubusercontent.com/concertypin/drug-search-mcp/main/assets/korea-drug-info-demo.mp4` when the portal requires a public URL.
- **Availability:** Republic of Korea (South Korea) only.
- **UI:** None. Do not submit screenshots or configure iframe/frame domains.

## Short description

Search and read Korean drug information from public data provided by the Republic of Korea's Ministry of Food and Drug Safety (MFDS).

## Full description

Korea Drug Info lets users search Korean medicines and read structured details such as efficacy, usage, precautions, interactions, side effects, storage, permit information, and cancellation information when supplied by MFDS. It uses authorized Korean Public Data Portal APIs operated by the Republic of Korea's Ministry of Food and Drug Safety (MFDS), normalizes their responses, and converts regulatory document content into readable Markdown. Korea Drug Info is an independent information service and is not an official MFDS application.

The service provides general reference information only. It is not medical advice, diagnosis, treatment, prescribing, a pharmacy, or a drug seller. Users should consult a qualified doctor or pharmacist and verify important information with the official MFDS source and the product labeling.

Every `search_drugs` and `read_drug_detail` result includes a short notice that the drug information is general reference only and not medical advice. Each tool description also gives users a concise pre-call warning, tells them not to include personal or health information, states the free best-effort conditions, and links to the published [Terms](https://drug-search-mcp.condev.workers.dev/terms) and [Privacy Policy](https://drug-search-mcp.condev.workers.dev/privacy).

## Tool annotation justifications

### `search_drugs`

- **readOnlyHint: true** — The tool only retrieves and lists public drug information. It does not create, modify, delete, or publish anything.
- **destructiveHint: false** — The tool has no destructive or state-changing operation.
- **idempotentHint: true** — Repeating the same search has no external side effect; it only retrieves data.
- **openWorldHint: true** — The tool queries the external MFDS public API to retrieve current public drug information without modifying that system.

### `read_drug_detail`

- **readOnlyHint: true** — The tool only retrieves public details for the supplied MFDS item sequence number.
- **destructiveHint: false** — The tool has no destructive or state-changing operation.
- **idempotentHint: true** — Repeating the same detail lookup has no external side effect.
- **openWorldHint: true** — The tool queries the external MFDS public API to retrieve current public drug information without modifying that system.

## Authentication and third-party API disclosure

The MCP endpoint does not require end-user authentication. The MFDS service credential is held server-side and is never returned to clients. Lookup parameters are sent to the MFDS public APIs through the Korean Public Data Portal. The service uses the authorized public API rather than scraping MFDS web pages, applies its own request limits, and caches successful public responses to reduce upstream traffic.

License status (confirmed by the service owner on 2026-08-09 via the data.go.kr
detail pages): both `DrbEasyDrugInfoService` and `DrugPrdtPrmsnInfoService07`
state 이용허락범위 제한 없음 (no usage restrictions) — functionally equivalent
to CC0 / 공공누리 제0유형: free use, modification, and commercial use are
permitted, and attribution is not legally required. The listing still retains
the MFDS attribution ("official Korean Public Data Portal APIs operated by the
Korean Ministry of Food and Drug Safety") as good practice and per portal norms.

## Technical facts for the owner-authored privacy policy

The final public `/privacy` and `/terms` pages are served directly from the
committed `legal/privacy.md` and `legal/terms.md` files. Those files are the
single source of truth for the published legal text, which accurately covers:

- No account, password, payment data, precise location, government identifier,
  or health-record input is requested.
- Explicit drug search parameters are sent to MFDS to fulfill the lookup.
- Cloudflare provides hosting, delivery, rate limiting, and edge caching.
- The optional `OpenAI-Ephemeral-User-Id` request header, when supplied by the
  host, is used only as a transient rate-limit key; it is not used for
  authentication, profiling, or advertising.
- Public MFDS responses are cached for 24 hours for searches and 48 hours for
  details under a SHA-256 key.
- Application observability and Wrangler metrics are disabled.
- Recipients, retention, user controls, and the support contact are stated in
  the committed Korean policy.

## Domain verification checklist

The challenge value must come from the OpenAI submission flow. Do not invent, commit, or place it in source code.

1. Obtain the challenge token from the OpenAI Apps submission portal.
2. In the Cloudflare dashboard, open the Worker connected to this repository.
3. Add an **encrypted secret** named exactly `OPENAI_APPS_CHALLENGE`.
4. Paste the token as the secret value and redeploy through the existing Cloudflare CI integration.
5. Verify that `GET https://drug-search-mcp.condev.workers.dev/.well-known/openai-apps-challenge` returns HTTP 200, the exact token as plain text, and `Cache-Control: no-store`.
6. Keep the endpoint at HTTP 404 until the real token is available; a placeholder token must not be used.

The code and tests already cover the configured-token and unconfigured-token behavior. The remaining step requires the real portal-issued token and Cloudflare dashboard access.

## Pre-submission checks

- ✅ Organization/individual identity verified in the OpenAI Platform dashboard (2026-08-09).
- Confirm the deployed privacy policy and terms URLs match the committed `legal/*.md` files.
- ✅ MFDS API authorization and attribution requirements confirmed (2026-08-09): authorized service key in use; license is 이용허락범위 제한 없음 (CC0-equivalent).
- Configure `OPENAI_APPS_CHALLENGE` with the portal-issued value.
- Submit no screenshots because this server has no UI.
- Re-run the production MCP client check for `search_drugs` and `read_drug_detail` after the final deployment.
