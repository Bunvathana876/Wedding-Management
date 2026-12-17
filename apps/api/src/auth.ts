import {
  BadRequestException,
  Body,
  CanActivate,
  ConflictException,
  Controller,
  ExecutionContext,
  Get,
  HttpCode,
  HttpException,
  Injectable,
  Logger,
  Module,
  Patch,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomBytes, argon2, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
import { Database } from './database';
import { digest, issueRecovery, recoveryTransport } from './governance/recovery';
import { fields, str } from './catalog/input';
import { LoginLimit } from './login-limit';

const lifetime = 7 * 24 * 60 * 60 * 1000;
const publicFields = { id: true, email: true, role: true, displayName: true, preferredLocale: true };
type Account = Prisma.UserGetPayload<{ select: typeof publicFields }>;
export interface AuthRequest extends Request {
  account: Account;
}

function cookieToken(req: Request) {
  return /(?:^|;\s*)wm_session=([\da-f]{64})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
}
function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    argon2(
      'argon2id',
      {
        message: password,
        nonce: Buffer.from(salt, 'hex'),
        tagLength: 64,
        memory: 65536,
        passes: 3,
        parallelism: 1,
      },
      (error, key) => (error ? reject(error) : resolve(key)),
    ),
  );
}
function passwordValue(value: unknown) {
  if (typeof value !== 'string' || value.length < 12 || value.length > 128) throw new BadRequestException();
  return value;
}
function emailValue(value: unknown) {
  if (
    typeof value !== 'string' ||
    value.length > 254 ||
    value.includes('\0') ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
  )
    throw new BadRequestException();
  return value.trim().toLowerCase();
}
function credentials(body: unknown) {
  const { email, password } = fields(body, ['email', 'password']);
  return { email: emailValue(email), password: passwordValue(password) };
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private db: Database) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<AuthRequest>();
    const token = cookieToken(req);
    const session =
      token &&
      (await this.db.session.findFirst({
        where: { digest: digest(token), expiresAt: { gt: new Date() }, user: { active: true } },
        select: { user: { select: publicFields } },
      }));
    if (!session) throw new UnauthorizedException();
    req.account = session.user;
    return true;
  }
}

@Controller('auth')
class AuthController {
  constructor(private db: Database) {}
  // Bound CPU and memory spent hashing on a single API instance.
  private hashing = 0;
  private loginLimit = new LoginLimit();
  private requests = new LoginLimit(3);
  private async hash(password: string) {
    const salt = randomBytes(16).toString('hex');
    return ['argon2id-v1', salt, (await this.key(password, salt)).toString('hex')].join(':');
  }
  private async key(password: string, salt: string) {
    if (this.hashing >= 2) throw new HttpException('Retry later', 429);
    this.hashing++;
    try {
      return await derive(password, salt);
    } finally {
      this.hashing--;
    }
  }
  private options() {
    return {
      httpOnly: true,
      sameSite: 'strict' as const,
      path: '/',
      secure: process.env.WEB_ORIGIN!.startsWith('https://'),
    };
  }
  @Post('register')
  async register(@Body() body: unknown) {
    const { email, password } = credentials(body);
    const passwordHash = await this.hash(password);
    try {
      return await this.db.$transaction(async (tx) => {
        const user = await tx.user.create({ data: { email, passwordHash }, select: publicFields });
        await tx.audit_logs.create({
          data: { actor_id: user.id, entity_id: user.id, action: 'account.registered' },
        });
        return user;
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
        throw new ConflictException();
      throw e;
    }
  }
  @Post('login')
  @HttpCode(200)
  async login(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const { email, password } = credentials(body);
    if (!this.loginLimit.admit(email)) throw new HttpException('Retry later', 429);
    const user = await this.db.user.findUnique({ where: { email } });
    const [version, salt, stored] = user?.passwordHash.split(':') ?? [
      'argon2id-v1',
      '0'.repeat(32),
      '0'.repeat(128),
    ];
    if (version !== 'argon2id-v1') throw new UnauthorizedException();
    const key = await this.key(password, salt);
    if (!timingSafeEqual(key, Buffer.from(stored, 'hex')) || !user?.active) throw new UnauthorizedException();
    const token = randomBytes(32).toString('hex');
    const account = await this.db.$transaction(async (tx) => {
      // An in-flight login must never recreate a session after a suspension or a password reset.
      const [locked] = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM users WHERE id=${user.id}::uuid AND active AND password_hash=${user.passwordHash} FOR UPDATE`;
      if (!locked) throw new UnauthorizedException();
      const current = await tx.user.findUniqueOrThrow({ where: { id: user.id }, select: publicFields });
      if (current.role !== user.role) throw new UnauthorizedException();
      await tx.session.create({
        data: { digest: digest(token), userId: user.id, expiresAt: new Date(Date.now() + lifetime) },
      });
      await tx.audit_logs.create({
        data: { actor_id: user.id, entity_id: user.id, action: 'account.login' },
      });
      return current;
    });
    res.cookie('wm_session', token, { ...this.options(), maxAge: lifetime });
    return account;
  }
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = cookieToken(req);
    if (token)
      await this.db.$transaction(async (tx) => {
        const [row] = await tx.$queryRaw<
          { user_id: string }[]
        >`DELETE FROM sessions WHERE digest=${digest(token)} RETURNING user_id`;
        if (row)
          await tx.audit_logs.create({
            data: { actor_id: row.user_id, entity_id: row.user_id, action: 'account.logout' },
          });
      });
    res.clearCookie('wm_session', this.options());
  }
  @Patch('me')
  @UseGuards(SessionGuard)
  async profile(@Req() req: AuthRequest, @Body() body: unknown) {
    const b = fields(body, ['displayName', 'preferredLocale']);
    if (
      !Object.keys(b).length ||
      (b.preferredLocale !== undefined && b.preferredLocale !== 'en' && b.preferredLocale !== 'km')
    )
      throw new BadRequestException();
    const displayName =
      b.displayName === undefined ? undefined : b.displayName === null ? null : str(b.displayName, 100);
    const preferredLocale = b.preferredLocale as string | undefined;
    return this.db.$transaction(async (tx) => {
      const result = await tx.user.updateMany({
        where: { id: req.account.id, active: true },
        data: { displayName, preferredLocale },
      });
      if (!result.count) throw new UnauthorizedException();
      const user = await tx.user.findUniqueOrThrow({ where: { id: req.account.id }, select: publicFields });
      await tx.audit_logs.create({
        data: { actor_id: user.id, entity_id: user.id, action: 'account.profile' },
      });
      return user;
    });
  }
  @Post('forgot-password')
  @HttpCode(202)
  forgot(@Body() body: unknown) {
    const b = fields(body, ['email', 'locale']);
    const email = emailValue(b.email);
    const locale = b.locale === undefined ? 'km' : b.locale;
    if (locale !== 'en' && locale !== 'km') throw new BadRequestException();
    if (recoveryTransport() === 'disabled') throw new HttpException('RECOVERY_DISABLED', 503);
    // Do not expose existence or delivery timing to the browser.
    if (this.requests.admit(email))
      void issueRecovery(this.db, email, locale).catch(() =>
        Logger.error('Could not issue reset', 'Recovery'),
      );
    return { accepted: true };
  }
  @Post('reset-password')
  @HttpCode(204)
  async reset(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const b = fields(body, ['token', 'password']);
    const password = passwordValue(b.password);
    const invalid = () => new BadRequestException('RESET_INVALID');
    if (typeof b.token !== 'string' || !/^[a-f0-9]{64}$/.test(b.token)) throw invalid();
    const hash = digest(b.token);
    const row = await this.db.password_reset_tokens.findFirst({
      where: { digest: hash, issued_at: { not: null }, expires_at: { gt: new Date() } },
    });
    if (!row) throw invalid();
    const passwordHash = await this.hash(password);
    await this.db.$transaction(async (tx) => {
      const [user] = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM users WHERE id=${row.user_id}::uuid AND active FOR UPDATE`;
      if (!user) throw invalid();
      const used =
        await tx.$executeRaw`DELETE FROM password_reset_tokens WHERE digest=${hash} AND user_id=${user.id}::uuid AND issued_at IS NOT NULL AND expires_at>clock_timestamp()`;
      if (!used) throw invalid();
      await tx.user.update({ where: { id: user.id }, data: { passwordHash } });
      await tx.password_reset_tokens.deleteMany({ where: { user_id: user.id } });
      await tx.session.deleteMany({ where: { userId: user.id } });
      await tx.audit_logs.create({
        data: { actor_id: user.id, entity_id: user.id, action: 'account.password_reset' },
      });
    });
    res.clearCookie('wm_session', this.options());
  }
  @Get('me')
  @UseGuards(SessionGuard)
  me(@Req() req: AuthRequest) {
    return req.account;
  }
}

@Module({ controllers: [AuthController], providers: [SessionGuard], exports: [SessionGuard] })
export class AuthModule {}
