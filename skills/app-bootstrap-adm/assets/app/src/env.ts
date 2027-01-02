import { defineEnvVars } from '@sveltejs/kit/env';
import { sourceCommit } from './lib/server/commit';

/** The environment variables the app reads. Import them from $app/env/private. */
export const variables = defineEnvVars({
  SOURCE_COMMIT: {
    description: 'The commit this build came from: a full GitHub SHA, or local. Set when building.',
    static: true,
    schema: sourceCommit,
  },
  DATABASE_URL: {
    description: 'The Postgres connection string. Needed only by pages that use the database.',
    schema: (value) => value,
  },
});
