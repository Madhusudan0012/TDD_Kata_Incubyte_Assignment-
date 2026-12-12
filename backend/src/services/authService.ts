import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { Config } from '../config';
import { AppError } from '../errors';
import { UserRepository } from '../repositories/userRepository';
import { PublicUser, Role, TokenPayload, User } from '../types';
import { isDuplicateKeyError } from '../utils/mongoErrors';
import { validateLogin, validateRegistration } from '../validators/authValidator';

type AuthConfig = Pick<Config, 'jwtSecret' | 'jwtExpiresIn' | 'bcryptRounds'>;

const toPublicUser = (u: User): PublicUser => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
});

/** Business rules for registration, login and token handling. */
export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly config: AuthConfig,
  ) {}

  async register(input: unknown): Promise<PublicUser> {
    const { name, email, password } = validateRegistration(input);

    if (await this.users.findByEmail(email)) {
      throw new AppError(409, 'Email is already registered');
    }

    const passwordHash = await bcrypt.hash(password, this.config.bcryptRounds);
    try {
      // Role is always 'user' here. Admins are created only by the seed script.
      const user = await this.users.create({ name, email, passwordHash, role: 'user' });
      return toPublicUser(user);
    } catch (err) {
      // Two simultaneous registrations can both pass the check above; the unique index catches the loser.
      if (isDuplicateKeyError(err)) {
        throw new AppError(409, 'Email is already registered');
      }
      throw err;
    }
  }

  /**
   * Logs in with email + password. Pass `requireRole` to restrict the entry point,
   * e.g. the admin login only accepts admin accounts.
   */
  async login(input: unknown, options: { requireRole?: Role } = {}) {
    const { email, password } = validateLogin(input);

    const user = await this.users.findByEmail(email);
    const passwordMatches = user ? await bcrypt.compare(password, user.passwordHash) : false;

    // Same message for unknown email and wrong password, so attackers can't probe for accounts.
    if (!user || !passwordMatches) throw new AppError(401, 'Invalid email or password');

    if (options.requireRole && user.role !== options.requireRole) {
      throw new AppError(403, `Access denied: ${options.requireRole} account required`);
    }

    return { token: this.signToken(user), user: toPublicUser(user) };
  }

  async getProfile(userId: string): Promise<PublicUser> {
    const user = await this.users.findById(userId);
    if (!user) throw new AppError(404, 'User not found');
    return toPublicUser(user);
  }

  verifyToken(token: string): TokenPayload {
    const payload = jwt.verify(token, this.config.jwtSecret, { algorithms: ['HS256'] });
    if (typeof payload === 'string') throw new Error('Malformed token payload');

    const userId = payload.sub;
    const role = payload.role;
    if (!userId || !Types.ObjectId.isValid(userId) || (role !== 'user' && role !== 'admin')) {
      throw new Error('Malformed token payload');
    }
    return { userId, role };
  }

  private signToken(user: User): string {
    return jwt.sign({ role: user.role }, this.config.jwtSecret, {
      subject: user.id,
      expiresIn: this.config.jwtExpiresIn,
      algorithm: 'HS256',
    });
  }
}