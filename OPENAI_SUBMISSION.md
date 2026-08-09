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
- **UI:** None. Do not submit screenshots or configure iframe/frame domains.

## Short description

Search and read Korean drug information from public Ministry of Food and Drug Safety (MFDS) data.

## Full description

Korea Drug Info lets users search Korean medicines and read structured details such as efficacy, usage, precautions, interactions, side effects, storage, permit information, and cancellation information when supplied by MFDS. It uses the official Korean Public Data Portal APIs operated by the Korean Ministry of Food and Drug Safety, normalizes their responses, and converts regulatory document content into readable Markdown.

The service provides general reference information only. It is not medical advice, diagnosis, treatment, prescribing, a pharmacy, or a drug seller. Users should consult a qualified doctor or pharmacist and verify important information with the official MFDS source and the product labeling.

Every `search_drugs` and `read_drug_detail` result also includes a short notice that the drug information is general reference only and not medical advice. Tool descriptions are intentionally kept factual (no disclaimer text) so the notice does not influence model behavior through description parsing.

## Tool annotation justifications

### `search_drugs`

- **readOnlyHint: true** — The tool only retrieves and lists public drug information. It does not create, modify, delete, or publish anything.
- **destructiveHint: false** — The tool has no destructive or state-changing operation.
- **idempotentHint: true** — Repeating the same search has no external side effect; it only retrieves data.
- **openWorldHint: true** — The tool makes a read-only network request to the external MFDS public API, which is outside the current MCP process. It does not modify that external system.

### `read_drug_detail`

- **readOnlyHint: true** — The tool only retrieves public details for the supplied MFDS item sequence number.
- **destructiveHint: false** — The tool has no destructive or state-changing operation.
- **idempotentHint: true** — Repeating the same detail lookup has no external side effect.
- **openWorldHint: true** — The tool makes a read-only network request to the external MFDS public API, which is outside the current MCP process. It does not modify that external system.

## Authentication and third-party API disclosure

The MCP endpoint does not require end-user authentication. The MFDS service credential is held server-side and is never returned to clients. Lookup parameters are sent to the MFDS public APIs through the Korean Public Data Portal. The service uses the authorized public API rather than scraping MFDS web pages, applies its own request limits, and caches successful public responses to reduce upstream traffic.

Before submission, confirm the current Korean Public Data Portal usage terms and any required source attribution for the specific MFDS services. The listing description should retain the MFDS attribution above.

Research status (2026-08-09, secondary sources): MFDS drug datasets on the portal are commonly released as CC-Zero (공공누리 제0유형) or 공공누리 제1유형 (attribution required; free use, modification, and commercial use otherwise). The listing's full description already names the provider ("official Korean Public Data Portal APIs operated by the Korean Ministry of Food and Drug Safety"), which satisfies the short attribution form ("출처: 식품의약품안전처(공공데이터포털 www.data.go.kr)"). Final confirmation of the exact license type for `DrbEasyDrugInfoService` and `DrugPrdtPrmsnInfoService07` must be done on their data.go.kr detail pages (portal login required); this does not block the code, only the final submission wording.

## Technical facts for the owner-authored privacy policy

The current public `/privacy` and `/terms` pages are intentionally provisional
until the service owner or qualified counsel replaces them with approved legal
text. The approved policy should accurately cover:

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
- The policy must state recipients, retention, user controls, and the support
  contact in legally approved language.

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

- Verify organization/individual identity in the OpenAI Platform dashboard.
- Confirm the privacy policy and terms URLs are publicly reachable.
- Confirm the MFDS API authorization and attribution requirements.
- Configure `OPENAI_APPS_CHALLENGE` with the portal-issued value.
- Submit no screenshots because this server has no UI.
- Re-run the production MCP client check for `search_drugs` and `read_drug_detail` after the final deployment.
