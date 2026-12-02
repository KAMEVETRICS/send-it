# Deployment templates

The app needs Node24+, a writable persistent SQLite directory, and HTTPS. Secrets are injected at runtime and must never be committed. See ../docs/OPERATIONS.md for configuration and recovery.

For a container deployment, use the root Dockerfile. The optional aws/compose.yaml template runs the app with Caddy and persistent database/certificate volumes; its hostname is configured for the public demo at thanks.sendstock.website. Copy aws/.env.production.example to aws/.env.production and fill it securely before starting. Do not use `down -v` on a deployment containing valuable data.

The live demo currently runs as a separate systemd service on an existing Lightsail host. One-off host migration and credential-transfer scripts are intentionally excluded from this repository. Adapt service paths and resource limits to your environment instead of applying unrelated host changes.
