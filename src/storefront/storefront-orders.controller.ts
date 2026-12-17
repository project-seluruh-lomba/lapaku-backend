import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { StorefrontService } from './storefront.service';
import { CancelOrderDto } from './dto/cancel-order.dto';
import { CreateOrderDto } from './dto/create-order.dto';
import { MyOrdersQueryDto } from './dto/my-orders-query.dto';

@ApiTags('Public - Orders')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.CUSTOMER)
@Controller('orders')
export class StorefrontOrdersController {
  constructor(private service: StorefrontService) {}

  @Post()
  createOrder(@CurrentUser() user: AuthUser, @Body() dto: CreateOrderDto) {
    return this.service.createOrder(user.id, dto);
  }

  @Get('me')
  listMyOrders(
    @CurrentUser() user: AuthUser,
    @Query() query: MyOrdersQueryDto,
  ) {
    return this.service.listMyOrders(user.id, query);
  }

  // Rute following dideklarasikan sebelum `me/:id` agar tidak tertangkap sebagai id pesanan.
  @Get('me/following')
  listMyFollowing(@CurrentUser() user: AuthUser) {
    return this.service.listMyFollowing(user.id);
  }

  @Post('me/following/:shopSlug')
  followShop(
    @CurrentUser() user: AuthUser,
    @Param('shopSlug') shopSlug: string,
  ) {
    return this.service.followShop(user.id, shopSlug);
  }

  @Delete('me/following/:shopSlug')
  unfollowShop(
    @CurrentUser() user: AuthUser,
    @Param('shopSlug') shopSlug: string,
  ) {
    return this.service.unfollowShop(user.id, shopSlug);
  }

  @Get('me/:id')
  getMyOrder(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.getMyOrder(user.id, id);
  }

  @Post('me/:id/reorder')
  reorderMyOrder(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.reorderMyOrder(user.id, id);
  }

  @Patch('me/:id/confirm-received')
  confirmReceivedOrder(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.confirmReceivedOrder(user.id, id);
  }

  @Patch('me/:id/cancel')
  cancelMyOrder(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: CancelOrderDto,
  ) {
    return this.service.cancelMyOrder(user.id, id, dto);
  }
}
