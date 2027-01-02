import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AdminModule } from './admin/admin.module.js';
import { AuthModule } from './auth/auth.module.js';
import { BotBanterModule } from './bot/bot-banter.module.js';
import { BotPersonaModule } from './bot/bot-persona.module.js';
import { ApiExceptionFilter } from './common/api-exception.filter.js';
import { LoadtestThrottlerGuard } from './common/loadtest-throttler.guard.js';
import { ContestsModule } from './contests/contests.module.js';
import { DatabaseModule } from './database/database.module.js';
import { DmsModule } from './dms/dms.module.js';
import { FriendsModule } from './friends/friends.module.js';
import { GatewayModule } from './gateway/gateway.module.js';
import { HealthModule } from './health/health.module.js';
import { HistoryModule } from './history/history.module.js';
import { KvModule } from './kv/kv.module.js';
import { LudoModule } from './ludo/ludo.module.js';
import { MailModule } from './mail/mail.module.js';
import { MemoryModule } from './memory/memory.module.js';
import { CourtpieceModule } from './courtpiece/courtpiece.module.js';
import { GadhaModule } from './gadha/gadha.module.js';
import { TeenpattiModule } from './teenpatti/teenpatti.module.js';
import { PresenceModule } from './presence/presence.module.js';
import { RealtimeModule } from './realtime/realtime.module.js';
import { SiteConfigModule } from './site-config/site-config.module.js';
import { SnakesModule } from './snakes/snakes.module.js';
import { TrophiesModule } from './trophies/trophies.module.js';
import { StorageModule } from './storage/storage.module.js';
import { TablesModule } from './tables/tables.module.js';
import { UsersModule } from './users/users.module.js';
import { AccountModule } from './account/account.module.js';
import { WalletModule } from './wallet/wallet.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // monorepo root .env then apps/server/.env (later wins via ConfigModule array order reverse)
      envFilePath: ['.env', '../../.env', '../.env'],
    }),
    ThrottlerModule.forRoot([
      {
        // Default high limit; auth routes override via @Throttle
        ttl: 60_000,
        limit: 10_000,
      },
    ]),
    DatabaseModule,
    KvModule,
    StorageModule,
    MailModule,
    SiteConfigModule,
    PresenceModule,
    RealtimeModule,
    NotificationsModule,
    HealthModule,
    HistoryModule,
    AuthModule,
    UsersModule,
    AccountModule,
    WalletModule,
    BotBanterModule,
    BotPersonaModule,
    TablesModule,
    LudoModule,
    SnakesModule,
    MemoryModule,
    CourtpieceModule,
    GadhaModule,
    TeenpattiModule,
    FriendsModule,
    DmsModule,
    ContestsModule,
    TrophiesModule,
    AdminModule,
    GatewayModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
    // Only apply throttling when decorators set limits — global guard still needed for @Throttle
    { provide: APP_GUARD, useClass: LoadtestThrottlerGuard },
  ],
})
export class AppModule {}
