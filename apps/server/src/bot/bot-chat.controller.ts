import { Body, Controller, Get, NotFoundException, Post, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import type { User } from '../auth/auth.types.js';
import { CurrentUser, SessionAuthGuard } from '../common/session-auth.guard.js';
import { defaultBotChatProvider } from './bot-chat.providers.js';
import { parseBotChatBody } from './bot-chat.parse.js';
import { SiteConfigService } from '../site-config/site-config.service.js';
import { BotChatService } from './bot-chat.service.js';

@Controller('api/bot-chat')
export class BotChatController {
  constructor(
    private readonly chat: BotChatService,
    private readonly site: SiteConfigService,
  ) {}

  private assertChatEnabled(user: User): void {
    if (user.isAdmin === true) return;
    if (!this.site.isLobbyNavVisible('chat')) throw new NotFoundException();
  }

  @Get('providers')
  @UseGuards(SessionAuthGuard)
  listProviders(@CurrentUser() user: User) {
    this.assertChatEnabled(user);
    const providers = this.chat.listProviders();
    const preferred = defaultBotChatProvider();
    return {
      providers,
      default: providers.includes(preferred) ? preferred : (providers[0] ?? null),
      starters: this.site.getBotChatStarters(),
    };
  }

  @Post()
  @UseGuards(SessionAuthGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async create(
    @CurrentUser() _user: User,
    @Body() body: unknown,
    @Res() res: Response,
  ): Promise<void> {
    this.assertChatEnabled(_user);
    const parsed = parseBotChatBody(body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    if (!this.chat.listProviders().includes(parsed.value.llmProvider)) {
      const configErr = this.chat.configurationError(parsed.value.llmProvider);
      res.status(503).json({ error: configErr ?? 'Bot chat is not available' });
      return;
    }

    if (parsed.value.stream) {
      await this.chat.streamTo(
        res,
        parsed.value.persona,
        parsed.value.messages,
        parsed.value.llmProvider,
      );
      return;
    }

    const { text, error } = await this.chat.completeDetailed(
      parsed.value.persona,
      parsed.value.messages,
      parsed.value.llmProvider,
    );
    if (!text) {
      res.status(503).json({ error: error ?? 'Bot chat is not available' });
      return;
    }
    res.json({ text, persona: parsed.value.persona, llmProvider: parsed.value.llmProvider });
  }
}
