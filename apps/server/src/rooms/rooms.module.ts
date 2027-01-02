import { Module, forwardRef } from '@nestjs/common';
import { AccountModule } from '../account/account.module.js';
import { BotBanterModule } from '../bot/bot-banter.module.js';
import { BotPersonaModule } from '../bot/bot-persona.module.js';
import { HistoryModule } from '../history/history.module.js';
import { KvModule } from '../kv/kv.module.js';
import { TableChipsModule } from '../table-chips/table-chips.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { RatingsModule } from '../ratings/ratings.module.js';
import { RoomsService } from './rooms.service.js';

@Module({
  imports: [
    KvModule,
    HistoryModule,
    TableChipsModule,
    BotBanterModule,
    BotPersonaModule,
    WalletModule,
    RatingsModule,
    forwardRef(() => AccountModule),
  ],
  providers: [RoomsService],
  exports: [RoomsService],
})
export class RoomsModule {}
