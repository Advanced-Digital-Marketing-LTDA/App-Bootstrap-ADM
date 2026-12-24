# SvelteKit app

Use Node 24.19.0 and npm 11.9.0. From the app directory:

```sh
cp .env.example .env
npm ci --ignore-scripts
npm run check
npm run dev
```

Edit `src/routes/+page.svelte` and add routes under `src/routes`. Keep private services in `src/lib/server`. Run `npm run build` and `npm start` to serve the production app at `http://localhost:3000`.

The start command reads `.env`. Set `ORIGIN` to the public HTTPS origin in production. The image sets `HOST=0.0.0.0` and `PORT=3000`; the local example binds to loopback. `SOURCE_COMMIT` is a public build input: a full GitHub commit SHA, or `local` for development. The starter pages run without a database; sending jobs needs the Compose stack below.

## Run the app, worker and Postgres

Set `SERVICE_PASSWORD_POSTGRES` in `.env` to a password of letters and numbers, then run:

```sh
docker compose up --build
```

Open `http://localhost:3000`. `compose.yaml` defines three services: `web`, `worker` and `postgres`. `compose.override.yaml` opens port 3000 on your computer only. Postgres keeps its data in the `postgres-data` volume. `docker compose down` keeps the volume; adding `--volumes` deletes it. Postgres reads the password only when it creates the volume.

The worker takes jobs from Postgres through `pg-boss`. Create each queue and its handler in `worker.js`, then send jobs from server code:

```ts
import { sendJob } from '$lib/server/jobs';

await sendJob('example', { orderId: 42 });
```

Handlers can run more than once for the same job, so make them safe to repeat.

## Deploy

In Coolify, use the Docker Compose build pack, base directory `/` and Compose location `/compose.yaml`. Give the `web` service the domain `https://your-domain:3000`, set `ORIGIN=https://your-domain`, and make the source commit available at build time. Coolify generates the Postgres password and handles the public proxy and HTTPS.

Check the home page, client assets, a missing route returning 404, `/healthz` returning `ok`, and `/build.json` matching the deployed revision. The starter blocks indexing with page metadata and `static/robots.txt`; update both when its public pages are ready.
