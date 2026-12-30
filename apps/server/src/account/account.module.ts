import { Module, forwardRef } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ContestsModule } from '../contests/contests.module.js';
import { FriendsModule } from '../friends/friends.module.js';
import { HistoryModule } from '../history/history.module.js';
import { LudoModule } from '../ludo/ludo.module.js';
import { PresenceModule } from '../presence/presence.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { RoomsModule } from '../rooms/rooms.module.js';
import { SiteConfigModule } from '../site-config/site-config.module.js';
import { TrophiesModule } from '../trophies/trophies.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { RatingsModule } from '../ratings/ratings.module.js';
import { AccountController } from './account.controller.js';
import { PrivacyService } from './privacy.service.js';

@Module({
  imports: [
    forwardRef(() => AuthModule),
    WalletModule,
    forwardRef(() => FriendsModule),
    HistoryModule,
    forwardRef(() => RoomsModule),
    forwardRef(() => ContestsModule),
    forwardRef(() => LudoModule),
    PresenceModule,
    RealtimeModule,
    SiteConfigModule,
    TrophiesModule,
    RatingsModule,
  ],
  controllers: [AccountController],
  providers: [PrivacyService],
  exports: [PrivacyService],
})
export class AccountModule {}
