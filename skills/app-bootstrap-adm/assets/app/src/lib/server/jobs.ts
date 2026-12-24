import { env } from '$env/dynamic/private';
import { PgBoss } from 'pg-boss';

let connection: Promise<PgBoss> | undefined;

async function connect() {
  if (!env.DATABASE_URL) throw new Error('DATABASE_URL is required to send jobs');
  // The worker runs queue maintenance and schedules.
  const boss = new PgBoss({ connectionString: env.DATABASE_URL, supervise: false, schedule: false });
  boss.on('error', console.error);
  await boss.start();
  process.once('sveltekit:shutdown', () => boss.stop());
  return boss;
}

/** Adds a job to a queue that worker.js created. */
export async function sendJob(queue: string, data: object) {
  connection ??= connect().catch(error => {
    connection = undefined;
    throw error;
  });
  return (await connection).send(queue, data);
}
