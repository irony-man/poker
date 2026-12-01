import { Module, forwardRef } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ContestsModule } from '../contests/contests.module.js';
import { FriendsModule } from '../friends/friends.module.js';
import { LudoModule } from '../ludo/ludo.module.js';
import { MemoryModule } from '../memory/memory.module.js';
import { CourtpieceModule } from '../courtpiece/courtpiece.module.js';
import { GadhaModule } from '../gadha/gadha.module.js';
import { TeenpattiModule } from '../teenpatti/teenpatti.module.js';
import { MatchmakingModule } from '../matchmaking/matchmaking.module.js';
import { RoomsModule } from '../rooms/rooms.module.js';
import { SiteConfigModule } from '../site-config/site-config.module.js';
import { SnakesModule } from '../snakes/snakes.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { PokerGateway } from './poker.gateway.js';

@Module({
  imports: [
    forwardRef(() => AuthModule),
    forwardRef(() => WalletModule),
    RoomsModule,
    MatchmakingModule,
    ContestsModule,
    LudoModule,
    SnakesModule,
    MemoryModule,
    CourtpieceModule,
    GadhaModule,
    TeenpattiModule,
    SiteConfigModule,
    forwardRef(() => FriendsModule),
  ],
  providers: [PokerGateway],
})
export class GatewayModule {}
