import { json } from '@sveltejs/kit';
import { sourceCommit } from '$lib/server/commit';

const commit = sourceCommit(process.env.SOURCE_COMMIT);

export const prerender = true;
export const GET = () => json({ commit });
