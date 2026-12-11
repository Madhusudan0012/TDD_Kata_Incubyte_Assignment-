export type Role = 'user' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  createdAt: Date;
}

/** Safe-to-expose user shape (no password hash). */
export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface TokenPayload {
  userId: string;
  role: Role;
}