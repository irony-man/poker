import { Module, forwardRef } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ContestsModule } from '../contests/contests.module.js';
import { FriendsModule } from '../friends/friends.module.js';
import { HistoryModule } from '../history/history.module.js';
import { SiteConfigModule } from '../site-config/site-config.module.js';
import { TrophyService } from './trophy.service.js';

@Module({
  imports: [
    forwardRef(() => AuthModule),
    SiteConfigModule,
    HistoryModule,
    forwardRef(() => ContestsModule),
    forwardRef(() => FriendsModule),
  ],
  providers: [TrophyService],
  exports: [TrophyService],
})
export class TrophiesModule {}
