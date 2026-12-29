# n8n-nodes-mailwoman

Official [n8n](https://n8n.io/) community node for [Mailwoman](https://mailwoman.post) — the offline address intelligence platform for parsing, geocoding, reverse geocoding, formatting, and standardization.

Built to meet [n8n Verified Community Node](https://docs.n8n.io/integrations/creating-nodes/deploy/submit-community-nodes/) standards: zero runtime dependencies, MIT license, `usableAsTool: true` for n8n AI Agents, and GitHub Actions OIDC provenance publishing.

## Installation

### Community Nodes (n8n UI)

1. Open **Settings > Community Nodes** in your n8n instance.
2. Select **Install**.
3. Enter `n8n-nodes-mailwoman` and confirm installation.

### Self-Hosted npm Installation

```bash
npm install n8n-nodes-mailwoman
```

## Credentials

Create a **Mailwoman API** credential in n8n:

- **Base URL** _(required)_: Base URL of your Mailwoman HTTP API server. Defaults to `http://localhost:9895` (the default port for `mailwoman serve`, Docker, and Helm deployments).
- **API Key** _(optional)_: Bearer token sent as `Authorization: Bearer <token>` when your Mailwoman instance sits behind an authenticated reverse proxy or hosted endpoint. Leave blank for unauthenticated local deployments.

The credential test sends `GET /health` to verify connectivity and liveness.

## Operations

All operations support n8n AI Agent tool invocation (`usableAsTool: true`) and per-item `Continue On Fail` error handling.

| Operation               | HTTP Endpoint       | Description                                                                                                                                                                                                   |
| ----------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Parse Address**       | `POST /parse`       | Parse a freeform or formatted postal address into structured components and a decoded address tree. Works immediately in parse-only mode with zero external gazetteer data.                                   |
| **Geocode Address**     | `POST /geocode`     | Resolve a postal address to WGS-84 coordinates, administrative hierarchy, provenance, optional placement positions, coordinate bias, parent scoping, and optional postal standardization.                     |
| **Reverse Geocode**     | `POST /reverse`     | Resolve a WGS-84 `(lat, lon)` coordinate to its containing Who's On First administrative hierarchy with optional `layers` and `limit` filters.                                                                |
| **Format Address**      | `POST /format`      | Render structured address components for a country into postal envelope lines, a canonical match key, optional postal standardization diagnostics, and optional UPU S42 (`U40.*`) elements.                   |
| **Standardize Address** | `POST /standardize` | Verify an address against postal registers and return canonicalized fields, formatting changes, field provenance, and action verdicts (`national`, `usps-pub28`, `afnor-nf-z-10-011`, `din-5008`, `upu-s42`). |

## Running a Self-Hosted Mailwoman Server

### Local CLI

```bash
npm install -g mailwoman
mailwoman serve
```

This starts the unified HTTP + OGC API on `http://localhost:9895`. Parsing (`/parse`) and formatting (`/format`) work out of the box with bundled neural weights. To enable `/geocode`, `/reverse`, and `/standardize`, pull the gazetteer data pack first:

```bash
mailwoman data pull places
```

### Docker

```bash
docker run --rm -p 9895:9895 ghcr.io/sister-software/mailwoman:latest
```

Mount a read-only gazetteer volume at `/data` and set `MAILWOMAN_CANDIDATE_DB=/data/wof/candidate.db` to enable forward and reverse geocoding.

### Kubernetes (Helm)

```bash
helm install mailwoman oci://ghcr.io/mailwoman/charts/mailwoman \
  --namespace mailwoman \
  --create-namespace \
  --wait
```

See [mailwoman/helm-charts](https://github.com/mailwoman/helm-charts) and [mailwoman/cloud-deploy](https://github.com/mailwoman/cloud-deploy) for production Kubernetes, ECS Fargate, and Terraform deployment blueprints.

## Development

```bash
npm install
npm run typecheck
npm run lint
npm run build
npm test
```

## License

[MIT](./LICENSE)
