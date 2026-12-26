---
name: deploy-app-contabo-coolify
description: Use when setting up or deploying a SvelteKit standalone Node application on a Contabo VPS with self-hosted Coolify.
---

# Host a SvelteKit app on Contabo and Coolify

Reuse the existing VPS and Coolify installation when available. One Docker Compose resource runs the app and Postgres; Coolify handles the public proxy and HTTPS. Follow the user's authorization for server changes.

## Prepare the server

For a new VPS, use Ubuntu 24.04 LTS and SSH key access. Coolify needs at least 2 CPU cores, 2 GB RAM and 10 GB disk; allow additional capacity for builds and retained images.

Use the Contabo firewall to allow public TCP 80 and 443. Restrict SSH to the operators and Coolify, keeping the current session open while checking access. Restrict direct dashboard ports 8000, 6001 and 6002 to operators during setup. Docker-published ports can bypass ordinary UFW rules.

On a fresh server without Coolify, connect with root or sudo access and use this pinned installer. Update the commit and checksum together when refreshing this recipe:

```sh
(
  set -eu
  coolify_installer=$(mktemp)
  trap 'rm -f "$coolify_installer"' EXIT
  curl -fsSL https://raw.githubusercontent.com/coollabsio/coolify/65262e639edd4fba4250074a6e7f59b21d964e2a/scripts/install.sh -o "$coolify_installer"
  printf '%s  %s\n' add4e64e82b5fcb751415a681c26db2bff939d4f034d024c632ba0b7dc03c090 "$coolify_installer" | sha256sum --check -
  sudo bash "$coolify_installer"
)
```

Create the first administrator immediately. Configure and verify an HTTPS dashboard domain, then close public access to direct dashboard ports. Back up `/data/coolify/source/.env` privately and validate the server in Coolify.

## Deploy the app

1. Connect the copied application's repository through Coolify's GitHub integration. Select its branch, server and project environment.
2. Select the Docker Compose build pack, base directory `/` and Compose location `/compose.yaml`. Set `ORIGIN=https://your-domain`. `ORIGIN` is the public origin behind the proxy and has no container port suffix. Coolify generates `SERVICE_PASSWORD_POSTGRES`; leave it unchanged after the first deployment, because Postgres reads it only when it creates its volume.
3. Enable source commit availability during the build in Advanced → Build so Coolify supplies `SOURCE_COMMIT` (older versions call this Include Source Commit in Build). It is a public Docker build argument. For application credentials, enable Runtime Variable and disable Build Variable. Use BuildKit secrets only when a build needs a credential.
4. Point the domain's A record at the VPS IPv4 address. Add AAAA only when IPv6 works. Add a domain for the `web` service with HTTPS and destination port, for example `https://example.com:3000`. Give `postgres` no domain. Visitors use port 443; Coolify forwards to container port 3000 and obtains the certificate.
5. Deploy. Verify home/client assets/404, `/healthz` returning `ok`, and `/build.json` matching the deployed Git commit. Confirm both services are running. Test HTTPS and the browser interaction. Enable public indexing when ready.
6. To update on every push, open Advanced → Deployment and set Auto deploy to Deploy on push (webhooks).

Each deployment builds first, then stops both containers and starts new ones, so expect a short outage. A failed build leaves the running version in place. Two Postgres servers never share the volume.

## Protect the database

Postgres data lives in the `postgres-data` volume and survives deployments. Deleting the Coolify resource also deletes its volumes unless you clear that option.

Schedule this on the server with the resource's UUID, copy the dumps off the server, and test a restore with `pg_restore`:

```sh
(
  set -eu
  umask 077
  container=$(docker ps --quiet --filter label=com.docker.compose.project=RESOURCE_UUID --filter label=com.docker.compose.service=postgres)
  [ -n "$container" ] || { echo 'Postgres is not running; no backup made.' >&2; exit 1; }
  file=/root/backups/app-$(date +%F-%H%M).dump
  mkdir -p /root/backups
  trap 'rm -f "$file.partial"' EXIT
  docker exec "$container" pg_dump -U app -Fc app > "$file.partial"
  docker exec -i "$container" pg_restore --list < "$file.partial" > /dev/null
  mv "$file.partial" "$file"
)
```

Stay on Postgres 18 for routine image updates. A new major version needs a dump and restore into a new volume.

## Recover a failed deployment

Retain the previous image and working configuration. If deployment fails, redeploy the previous commit and verify its marker and routes. This leaves the database as it is. Record server, domain, revision and checks on the project task without credentials. Keep an existing CDN when the project uses one.
