import { Module, forwardRef } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { FriendsModule } from '../friends/friends.module.js';
import { DmsController } from './dms.controller.js';
import { DmsService } from './dms.service.js';

@Module({
  imports: [forwardRef(() => AuthModule), FriendsModule],
  controllers: [DmsController],
  providers: [DmsService],
  exports: [DmsService],
})
export class DmsModule {}
