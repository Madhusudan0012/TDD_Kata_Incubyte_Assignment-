import os from 'os';
import mongoose from 'mongoose';
import { BookingModel } from './models/bookingModel';
import { EventModel } from './models/eventModel';
import { UserModel } from './models/userModel';

// Workaround for a MongoDB Node driver bug (7.6+) that breaks the connection handshake under Jest
// ("Missing required sub-document 'driver'"). Harmless to keep in production.
const connectOptions = { runtimeAdapters: { os } } as unknown as mongoose.ConnectOptions;

export async function connectDb(uri: string): Promise<void> {
  await mongoose.connect(uri, connectOptions);
  // Make sure indexes (e.g. unique email, unique event code) exist before serving requests.
  await Promise.all([UserModel.init(), EventModel.init(), BookingModel.init()]);
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
}