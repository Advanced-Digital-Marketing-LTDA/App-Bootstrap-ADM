# SvelteKit app

Use Node 24.19.0 and npm 11.9.0. From the app directory:

```sh
cp .env.example .env
npm ci --ignore-scripts
npm run check
npm run dev
```

Edit `src/routes/+page.svelte` and add routes under `src/routes`. Keep private services in `src/lib/server`, and declare every environment variable the app reads in `src/env.ts`. Run `npm run build` and `npm start` to serve the production app at `http://localhost:3000`.

The start command reads `.env`. Set `ORIGIN` to the public HTTPS origin in production. The image sets `HOST=0.0.0.0` and `PORT=3000`; the local example binds to loopback. `SOURCE_COMMIT` is a public build input: a full GitHub commit SHA, or `local` for development. A build without it fails. The starter pages run without a database.

## Test the app

```sh
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:browser
npm run test:mutation
```

`npm test` runs the server code, with a real Postgres inside the test. The browser tests use the built app on desktop and phone screens. Each test checks a rule over many generated inputs; add rules for new features in `tests`, and leave page text out of them. `npm run test:mutation` plants faults in `src/lib` and `src/routes` and counts how many the tests catch: at least 80% is the goal.

## Run the app and Postgres

Set `SERVICE_PASSWORD_POSTGRES` in `.env` to a password of letters and numbers, then run:

```sh
docker compose up --build
```

Open `http://localhost:3000`. `compose.yaml` defines two services: `web` and `postgres`. `compose.override.yaml` opens port 3000 on your computer only. Postgres keeps its data in the `postgres-data` volume. `docker compose down` keeps the volume; adding `--volumes` deletes it. Postgres reads the password only when it creates the volume.

Compose gives the app its connection string as `DATABASE_URL`. Query it from server code:

```ts
import { db } from '#lib/server/db.js';

const { rows } = await db().query('select * from orders where id = $1', [id]);
```

## Deploy

In Coolify, use the Docker Compose build pack, base directory `/` and Compose location `/compose.yaml`. Give the `web` service the domain `https://your-domain:3000`, set `ORIGIN=https://your-domain`, and make the source commit available at build time. Coolify generates the Postgres password and handles the public proxy and HTTPS.

Check the home page, client assets, a missing route returning 404, `/healthz` returning `ok`, and `/build.json` matching the deployed revision. The starter blocks indexing with page metadata and `static/robots.txt`; update both when its public pages are ready.
