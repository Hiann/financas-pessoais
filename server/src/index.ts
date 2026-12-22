import { config } from './config.ts';
import { createPool } from './db/connection.ts';
import { migrate } from './db/migrate.ts';
import { createRepository } from './db/repository.ts';
import { createApp } from './app.ts';

const pool = createPool();
await migrate(pool);

const server = createApp(pool, createRepository(pool)).listen(config.port, () => {
  console.log(`Finanças Pessoais rodando em http://localhost:${config.port}`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => {
      void pool.end().then(() => process.exit(0));
    });
  });
}
