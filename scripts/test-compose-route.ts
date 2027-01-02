// test-compose.mjs copies this route into its temporary app.
import { db } from '#lib/server/db.js';

export const GET = async () => {
  const { rows } = await db().query('select value from deployment_check');
  return new Response(rows[0].value);
};
