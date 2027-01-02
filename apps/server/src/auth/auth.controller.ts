import {
  BadRequestException,
  Body,
  Controller,
  Get,
  GoneException,
  HttpCode,
  Post,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  ForgotPasswordBodySchema,
  GoogleAuthBodySchema,
  InstagramAuthBodySchema,
  LoginBodySchema,
  ResetPasswordBodySchema,
  SignupBodySchema,
  VerifyEmailBodySchema,
} from '@poker/protocol';
import type { Request } from 'express';
import { toAuthHttpError } from './auth.errors.js';
import { AuthService } from './auth.service.js';
import { bearerToken } from './bearer.js';

function sessionMeta(req: Request): { userAgent: string | null; ip: string | null } {
  const forwarded = req.header('x-forwarded-for');
  const ip = (forwarded?.split(',')[0] ?? req.ip ?? '').trim() || null;
  return { userAgent: req.header('user-agent') ?? null, ip };
}

function safeNextPath(next: string | null | undefined): string {
  if (!next) return '/';
  const path = next.trim();
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('://')) return '/';
  if (path.startsWith('/sign-in') || path.startsWith('/sign-up')) return '/';
  if (path.startsWith('/auth/instagram')) return '/';
  return path;
}

@Controller('api')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('signup')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async signup(@Body() body: unknown, @Req() req: Request) {
    const parsed = SignupBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    try {
      return await this.auth.signup(
        parsed.data.username,
        parsed.data.password,
        parsed.data.avatarId,
        parsed.data.email,
        sessionMeta(req),
      );
    } catch (err) {
      throw toAuthHttpError(err, 'Signup failed');
    }
  }

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async login(@Body() body: unknown, @Req() req: Request) {
    const parsed = LoginBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    try {
      return await this.auth.login(parsed.data.username, parsed.data.password, sessionMeta(req));
    } catch (err) {
      throw toAuthHttpError(err, 'Login failed');
    }
  }

  /** Sign in (or sign up) with a Google ID token. New users get `{ needsUsername }` first. */
  @Post('auth/google')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async googleSignIn(@Body() body: unknown) {
    const parsed = GoogleAuthBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    try {
      const result = await this.auth.googleSignIn(parsed.data.idToken, {
        username: parsed.data.username,
        avatarId: parsed.data.avatarId,
      });
      if (result.kind === 'needs_username') {
        return {
          needsUsername: true,
          suggestedUsername: result.suggestedUsername,
          email: result.email ?? null,
        };
      }
      return result.session;
    } catch (err) {
      throw toAuthHttpError(err, 'Google sign-in failed');
    }
  }

  @Get('auth/instagram/start')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async instagramStart(
    @Req() req: Request,
    @Query('next') next?: string,
    @Query('intent') intentRaw?: string,
  ) {
    const intent = intentRaw === 'link' ? 'link' : 'login';
    const token = bearerToken(req.header('authorization') ?? req.header('Authorization') ?? undefined);
    const sessionUser = token ? await this.auth.resolveSession(token) : null;
    if (intent === 'link' && !sessionUser) {
      throw new UnauthorizedException({ error: 'Sign in required' });
    }
    try {
      return {
        url: this.auth.instagramAuthorizeUrl({
          intent,
          next: safeNextPath(next),
          userId: intent === 'link' ? sessionUser?.id : undefined,
        }),
      };
    } catch (err) {
      throw toAuthHttpError(err, 'Instagram sign-in is not available');
    }
  }

  /** Exchange an Instagram authorization code, or finish username setup with a pending token. */
  @Post('auth/instagram')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async instagramSignIn(@Req() req: Request, @Body() body: unknown) {
    const parsed = InstagramAuthBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    try {
      const token = bearerToken(
        req.header('authorization') ?? req.header('Authorization') ?? undefined,
      );
      const sessionUser = token ? await this.auth.resolveSession(token) : null;
      const result = parsed.data.pendingToken
        ? await this.auth.instagramSignInFromPending(parsed.data.pendingToken, {
            username: parsed.data.username,
            avatarId: parsed.data.avatarId,
          })
        : await this.auth.instagramSignInFromCode(parsed.data.code!, parsed.data.state!, {
            username: parsed.data.username,
            avatarId: parsed.data.avatarId,
            sessionUserId: sessionUser?.id,
          });
      if (result.kind === 'needs_username') {
        return {
          needsUsername: true,
          suggestedUsername: result.suggestedUsername,
          instagramUsername: result.instagramUsername,
          pendingToken: result.pendingToken,
          next: result.next,
        };
      }
      if (result.kind === 'linked') {
        return { linked: true as const, next: result.next };
      }
      return { ...result.session, next: result.next };
    } catch (err) {
      throw toAuthHttpError(err, 'Instagram sign-in failed');
    }
  }

  @Post('auth/verify-email')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async verifyEmail(@Body() body: unknown) {
    const parsed = VerifyEmailBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: 'This link is invalid or has expired' });
    }
    try {
      const user = await this.auth.verifyEmail(parsed.data.token);
      return { ok: true, email: user.email };
    } catch (err) {
      throw toAuthHttpError(err, 'Could not verify email');
    }
  }

  /** Always 200 so the response never reveals whether an account or email exists. */
  @Post('auth/forgot-password')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  forgotPassword(@Body() body: unknown) {
    const parsed = ForgotPasswordBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: 'Enter your username or email' });
    }
    void this.auth.requestPasswordReset(parsed.data.identifier).catch(() => undefined);
    return { ok: true };
  }

  /** Lets the reset page show "link expired" up front instead of after the user types a password. */
  @Post('auth/reset-password/check')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async checkResetToken(@Body() body: unknown) {
    const parsed = VerifyEmailBodySchema.safeParse(body);
    if (!parsed.success) return { valid: false };
    return { valid: await this.auth.isResetTokenValid(parsed.data.token) };
  }

  @Post('auth/reset-password')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async resetPassword(@Body() body: unknown) {
    const parsed = ResetPasswordBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    try {
      const user = await this.auth.resetPassword(parsed.data.token, parsed.data.password);
      return { ok: true, username: user.username };
    } catch (err) {
      throw toAuthHttpError(err, 'Could not reset password');
    }
  }

  @Post('logout')
  @HttpCode(200)
  async logout(@Req() req: Request) {
    const token = bearerToken(req.header('authorization') ?? req.header('Authorization') ?? undefined);
    if (token) await this.auth.revokeSession(token);
    return { ok: true };
  }

  @Post('logout-all')
  @HttpCode(200)
  async logoutAll(@Req() req: Request) {
    const token = bearerToken(req.header('authorization') ?? req.header('Authorization') ?? undefined);
    if (!token) {
      throw new UnauthorizedException({ error: 'Sign in required' });
    }
    const user = await this.auth.resolveSession(token);
    if (!user) {
      throw new UnauthorizedException({ error: 'Session expired' });
    }
    await this.auth.revokeAllSessions(user.id);
    return { ok: true };
  }

  @Post('register')
  register() {
    throw new GoneException({
      error: 'Anonymous register removed. Use /api/signup or /api/login.',
    });
  }

  @Post('ticket')
  async ticket(@Req() req: Request) {
    const token = bearerToken(req.header('authorization') ?? req.header('Authorization') ?? undefined);
    if (!token) {
      throw new UnauthorizedException({ error: 'Sign in required' });
    }
    const user = await this.auth.resolveSession(token);
    if (!user) {
      throw new UnauthorizedException({ error: 'Session expired or invalid' });
    }
    const ticket = await this.auth.issueTicketAndPersist(user.id);
    return {
      ticket,
      userId: user.id,
      name: user.name,
      username: user.username,
      avatarId: user.avatarId,
      avatarUrl: user.avatarUrl,
      chipBalance: user.chipBalance,
      whuffieBalance: user.whuffieBalance,
    };
  }
}
