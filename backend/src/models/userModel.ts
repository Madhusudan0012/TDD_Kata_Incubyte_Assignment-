import { model, Schema } from 'mongoose';
import { Role } from '../types';

export interface UserDoc {
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  createdAt: Date;
}

const userSchema = new Schema<UserDoc>(
  {
    name: { type: String, required: true, trim: true },
    // The unique index is the real guard against duplicate emails, even under concurrent requests.
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['user', 'admin'], default: 'user', required: true },
  },
  { timestamps: true },
);

export const UserModel = model<UserDoc>('User', userSchema);