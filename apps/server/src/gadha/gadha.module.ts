import { Module, forwardRef } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ContestsModule } from '../contests/contests.module.js';
import { CourtpieceModule } from '../courtpiece/courtpiece.module.js';
import { LudoModule } from '../ludo/ludo.module.js';
import { RoomsModule } from '../rooms/rooms.module.js';
import { SiteConfigModule } from '../site-config/site-config.module.js';
import { SnakesModule } from '../snakes/snakes.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { GadhaController } from './gadha.controller.js';
import { GadhaGatewayHandler } from './gadha.gateway-handler.js';
import { GadhaRoomsService } from './gadha.service.js';

@Module({
  imports: [
    RoomsModule,
    ContestsModule,
    LudoModule,
    SnakesModule,
    SiteConfigModule,
    WalletModule,
    forwardRef(() => CourtpieceModule),
    forwardRef(() => AuthModule),
  ],
  controllers: [GadhaController],
  providers: [GadhaRoomsService, GadhaGatewayHandler],
  exports: [GadhaRoomsService, GadhaGatewayHandler],
})
export class GadhaModule {}
