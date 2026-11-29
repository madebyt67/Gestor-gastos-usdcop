const app = require('./app');
const { getEnv } = require('./config/env');
const { initDb, closeDb } = require('./config/db');

async function startServer() {
  const env = getEnv();
  await initDb();

  const server = app.listen(env.port, () => {
    console.log(`Servidor corriendo en http://localhost:${env.port}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await closeDb();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('Error al iniciar el servidor:', err);
  process.exit(1);
});
