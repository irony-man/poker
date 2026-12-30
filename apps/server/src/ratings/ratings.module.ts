import { Module } from '@nestjs/common';
import { RatingService } from './rating.service.js';

@Module({
  providers: [RatingService],
  exports: [RatingService],
})
export class RatingsModule {}
