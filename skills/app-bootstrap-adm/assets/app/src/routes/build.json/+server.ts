import { json } from '@sveltejs/kit';
import { SOURCE_COMMIT } from '$env/static/private';
import { sourceCommit } from '$lib/server/commit';

const commit = sourceCommit(SOURCE_COMMIT);

export const prerender = true;
export const GET = () => json({ commit });
