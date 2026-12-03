import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { TeenpattiController } from './teenpatti.controller.js';
import { TeenpattiGatewayHandler } from './teenpatti.gateway-handler.js';
import { TeenpattiRoomsService } from './teenpatti.service.js';

@Module({
  imports: [AuthModule],
  controllers: [TeenpattiController],
  providers: [TeenpattiRoomsService, TeenpattiGatewayHandler],
  exports: [TeenpattiRoomsService, TeenpattiGatewayHandler],
})
export class TeenpattiModule {}
