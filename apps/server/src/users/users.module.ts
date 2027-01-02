import { Module, forwardRef } from '@nestjs/common';
import { AccountModule } from '../account/account.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { FriendsModule } from '../friends/friends.module.js';
import { HistoryModule } from '../history/history.module.js';
import { PresenceModule } from '../presence/presence.module.js';
import { RoomsModule } from '../rooms/rooms.module.js';
import { TrophiesModule } from '../trophies/trophies.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { RatingsModule } from '../ratings/ratings.module.js';
import { PublicUsersController } from './public-users.controller.js';
import { UsersController } from './users.controller.js';

@Module({
  imports: [
    forwardRef(() => AuthModule),
    forwardRef(() => WalletModule),
    forwardRef(() => FriendsModule),
    forwardRef(() => AccountModule),
    HistoryModule,
    PresenceModule,
    RoomsModule,
    TrophiesModule,
    RatingsModule,
  ],
  controllers: [UsersController, PublicUsersController],
})
export class UsersModule {}
