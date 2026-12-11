import { HydratedDocument, Types } from 'mongoose';
import { UserDoc, UserModel } from '../models/userModel';
import { Role, User } from '../types';

interface NewUser {
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
}

const toUser = (doc: HydratedDocument<UserDoc>): User => ({
  id: doc.id,
  name: doc.name,
  email: doc.email,
  passwordHash: doc.passwordHash,
  role: doc.role,
  createdAt: doc.createdAt,
});

/** All database access for users lives here, so services never touch Mongoose directly. */
export class UserRepository {
  async create(data: NewUser): Promise<User> {
    return toUser(await UserModel.create(data));
  }

  async findByEmail(email: string): Promise<User | undefined> {
    const doc = await UserModel.findOne({ email });
    return doc ? toUser(doc) : undefined;
  }

  async findById(id: string): Promise<User | undefined> {
    if (!Types.ObjectId.isValid(id)) return undefined; // avoids a CastError
    const doc = await UserModel.findById(id);
    return doc ? toUser(doc) : undefined;
  }
}