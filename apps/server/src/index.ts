import { createApp } from './app.js';

const app = createApp({ logger: true });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    app.close().catch(() => { process.exitCode = 1; });
  });
}

app.listen({ host: process.env.HOST ?? '0.0.0.0', port: Number(process.env.PORT ?? 3000) }).catch((error: unknown) => {
  app.log.error(error, 'Server failed to start');
  process.exitCode = 1;
});
