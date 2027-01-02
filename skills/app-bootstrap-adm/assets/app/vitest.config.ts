import { mergeConfig } from 'vitest/config';
import app from './vite.config.js';

// SvelteKit does not start without it.
process.env.SOURCE_COMMIT = 'local';

export default mergeConfig(app, { test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000 } });
