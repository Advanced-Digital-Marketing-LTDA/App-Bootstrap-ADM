import { PgBoss } from 'pg-boss';

const boss = new PgBoss(process.env.DATABASE_URL);
boss.on('error', console.error);
await boss.start();

// Replace this example. The app adds jobs with sendJob() from $lib/server/jobs.
await boss.createQueue('example');
await boss.work('example', async ([job]) => ({ received: job.data }));

console.log('Worker is ready.');

// Finish the current jobs before Docker's 30-second stop limit.
const stop = () => boss.stop({ timeout: 20_000 });
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
