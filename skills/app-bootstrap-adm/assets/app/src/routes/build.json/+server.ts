import { SOURCE_COMMIT } from '$app/env/private';

export const prerender = true;
export const GET = () => Response.json({ commit: SOURCE_COMMIT });
