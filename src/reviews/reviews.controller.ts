import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { ReviewsService } from './reviews.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { ReportReviewDto } from './dto/report-review.dto';

/** Ulasan sebagai pelanggan login (P18): tulis, lapor, dan sign upload foto. */
@ApiTags('Reviews')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.CUSTOMER)
@Controller('reviews')
export class ReviewsController {
  constructor(private service: ReviewsService) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  createReview(@CurrentUser() user: AuthUser, @Body() dto: CreateReviewDto) {
    return this.service.createReview(user.id, dto);
  }

  @Post('media/sign')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(200)
  signReviewUpload(@CurrentUser() user: AuthUser) {
    return this.service.signReviewUpload(user.id);
  }

  @Post(':id/report')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  reportReview(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ReportReviewDto,
  ) {
    return this.service.reportReview(user.id, id, dto);
  }
}

/** Daftar ulasan publik per produk (P18) — tanpa token, seperti detail produk. */
@ApiTags('Public - Reviews')
@Public()
@Controller('public')
export class PublicReviewsController {
  constructor(private service: ReviewsService) {}

  @Get('shops/:slug/products/:productId/reviews')
  listForProduct(
    @Param('slug') slug: string,
    @Param('productId') productId: string,
  ) {
    return this.service.listForProduct(slug, productId);
  }
}
