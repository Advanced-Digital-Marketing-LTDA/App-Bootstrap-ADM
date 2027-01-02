---
name: app-bootstrap-adm
description: Use when starting or simplifying a SvelteKit application with a standalone Node server and self-hosted Coolify deployment.
---

# Prepare a SvelteKit app

Use the [copyable app](assets/app/README.md) for a new application. It uses SvelteKit, adapter-node and one npm lockfile. Docker Compose runs the app and Postgres together.

1. Inspect the target's instructions, current work, routes, environment and selected services. Preserve existing routes and data.
2. Copy `assets/app/.`, including dotfiles, into an empty project. Use the pinned Node/npm versions. Copy `.env.example` to `.env`, then run `npm ci --ignore-scripts`, `npm run check` and `npm run dev`.
3. Replace `src/routes/+page.svelte` with the app's first required flow. Put server handlers in `+server.ts` and private services in `src/lib/server/`. Query Postgres with `db()` from `#lib/server/db.js` and pass values as parameters. Declare runtime credentials in `src/env.ts` and import them from `$app/env/private`; send only public data to the browser.
4. Add authentication, file storage or provider integrations when requested. Verify their actual access rules and failure paths with isolated test resources. For Stripe billing, set Prices up in Stripe only and find each active Price by its lookup key; never put Price ids or lookup keys in environment variables.
5. Add tests for the app's own behavior to `tests`, as rules over generated inputs. Run `npm run check`, `npm run lint`, `npm test`, `npm run build`, `npx playwright install chromium` and `npm run test:browser`, then `npm start`. Run `npm run test:mutation` after changing server code. Check the page, client assets, missing-route 404, `/healthz` and `/build.json`. Test the interaction and its failure feedback in a browser. Set `SERVICE_PASSWORD_POSTGRES` in `.env`, run `docker compose up --build` and check that both services start.
6. Use [Contabo/Coolify hosting](../deploy-app-contabo-coolify/SKILL.md) for deployment. Record the revision and checks on the project task.

Use `node build/index.js` in production. Configure `HOST`, `PORT` and the public `ORIGIN` at runtime. The starter pages run without a database. The Compose stack needs a Postgres password, which Coolify generates. Enable indexing when its public pages are ready.
