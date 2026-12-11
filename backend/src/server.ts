import 'dotenv/config';
import { createApp } from './app';
import { loadConfig } from './config';
import { connectDb } from './db';

async function main() {
  const config = loadConfig();
  await connectDb(config.mongoUri);
  createApp(config).listen(config.port, () => {
    console.log(`API listening on http://localhost:${config.port}`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});