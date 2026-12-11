import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { loadConfig } from '../config';
import { connectDb, disconnectDb } from '../db';
import { UserRepository } from '../repositories/userRepository';

async function main() {
  const config = loadConfig();
  const { ADMIN_NAME = 'Admin', ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD are required');

  await connectDb(config.mongoUri);
  const users = new UserRepository();
  const email = ADMIN_EMAIL.trim().toLowerCase();

  if (await users.findByEmail(email)) {
    console.log(`Admin ${email} already exists, nothing to do.`);
  } else {
    await users.create({
      name: ADMIN_NAME,
      email,
      passwordHash: await bcrypt.hash(ADMIN_PASSWORD, config.bcryptRounds),
      role: 'admin',
    });
    console.log(`Admin ${email} created.`);
  }
  await disconnectDb();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});