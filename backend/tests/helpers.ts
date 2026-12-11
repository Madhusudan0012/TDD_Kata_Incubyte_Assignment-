import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app';
import { Config } from '../src/config';
import { connectDb, disconnectDb } from '../src/db';
import { UserRepository } from '../src/repositories/userRepository';

export const testConfig: Config = {
  port: 0,
  jwtSecret: 'test-secret',
  jwtExpiresIn: '1h',
  bcryptRounds: 4, // low cost keeps tests fast
  mongoUri: '', // supplied by the memory server
};

/** Call once at the top of a test file: starts a throwaway MongoDB and wipes it between tests. */
export function useTestDb() {
  let mongod: MongoMemoryServer;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await connectDb(mongod.getUri());
  });

  afterEach(async () => {
    for (const collection of Object.values(mongoose.connection.collections)) {
      await collection.deleteMany({});
    }
  });

  afterAll(async () => {
    await disconnectDb();
    await mongod.stop();
  });
}

export function buildTestApp() {
  return { app: createApp(testConfig) };
}

export const validUser = {
  name: 'Asha Rao',
  email: 'asha@example.com',
  password: 'Password@123',
};

/** Inserts an admin directly, since register never creates admins. */
export async function insertAdmin(email = 'admin@example.com', password = 'Admin@12345') {
  await new UserRepository().create({
    name: 'Admin',
    email,
    passwordHash: await bcrypt.hash(password, 4),
    role: 'admin',
  });
  return { email, password };
}