import { Module } from '@nestjs/common';
import { BotPersonaService } from './bot-persona.service.js';

@Module({
  providers: [BotPersonaService],
  exports: [BotPersonaService],
})
export class BotPersonaModule {}
