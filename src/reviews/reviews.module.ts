import { Module } from '@nestjs/common';
import { ReviewsService } from './reviews.service';
import { PublicReviewsController, ReviewsController } from './reviews.controller';

@Module({
  controllers: [ReviewsController, PublicReviewsController],
  providers: [ReviewsService],
})
export class ReviewsModule {}
