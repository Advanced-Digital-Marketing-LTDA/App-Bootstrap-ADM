import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

/** A real Postgres inside the test. Its server can stop and start again at the same address, and keeps its data. */
export async function startPostgres() {
  const database = await PGlite.create();
  const listen = async (port: number) => {
    const server = new PGLiteSocketServer({ db: database, host: '127.0.0.1', port, maxConnections: 20 });
    await server.start();
    return server;
  };
  let server = await listen(0);
  const address = server.getServerConn();
  return {
    url: `postgres://postgres@${address}/postgres`,
    connections: () => server.getStats().activeConnections,
    async restart() {
      await server.stop();
      server = await listen(Number(address.split(':')[1]));
    },
    async stop() {
      await server.stop();
      await database.close();
    },
  };
}
