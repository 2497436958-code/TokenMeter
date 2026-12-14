# Security Policy

## Local-First Privacy Architecture

- **Zero Telemetry**: TokenMeter never sends analytics, logs, or prompt contents to external third-party servers.
- **Metadata Only**: The local collector reads only token counts, model identifiers, timestamps, and optional project folder names — never conversation transcripts or code diffs.
- **Hashed Device Keys**: Device API keys (`tm_dev_...`) are shown only once on creation and stored as SHA-256 hashes in SQLite.
- **Optional Admin Auth**: When exposing TokenMeter on a shared network, set the `ADMIN_TOKEN` environment variable to protect dashboard and device-management routes.

## Reporting a Vulnerability

If you discover a security vulnerability, please **do not** open a public GitHub issue with exploit details. Instead, use GitHub's private security advisory feature (**Security -> Advisories -> Report a vulnerability**) or contact the repository maintainers directly with reproduction steps.
