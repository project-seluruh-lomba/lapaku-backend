import {
  Body,
  Controller,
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
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { StaffService } from './staff.service';
import { StaffAdjustStockDto } from './dto/staff-adjust-stock.dto';
import { StaffChangePasswordDto } from './dto/staff-change-password.dto';
import { StaffNotificationQueryDto } from './dto/staff-notification-query.dto';
import { StaffOrderQueryDto } from './dto/staff-order-query.dto';
import { StaffProductQueryDto } from './dto/staff-product-query.dto';
import { StaffStockMovementQueryDto } from './dto/staff-stock-movement-query.dto';
import { StaffUpdateOrderStatusDto } from './dto/staff-update-order-status.dto';

@ApiTags('Staff')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.STAFF)
@Controller('staff')
export class StaffController {
  constructor(private service: StaffService) {}

  @Get('dashboard')
  dashboard(@CurrentUser() user: AuthUser) {
    return this.service.dashboard(user.id);
  }

  @Get('shop')
  shop(@CurrentUser() user: AuthUser) {
    return this.service.shop(user.id);
  }

  @Get('categories')
  categories(@CurrentUser() user: AuthUser) {
    return this.service.categories(user.id);
  }

  @Get('products')
  products(
    @CurrentUser() user: AuthUser,
    @Query() query: StaffProductQueryDto,
  ) {
    return this.service.listProducts(user.id, query);
  }

  @Get('products/:id')
  product(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.getProduct(user.id, id);
  }

  @Get('products/:id/stock-movements')
  stockMovements(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query() query: StaffStockMovementQueryDto,
  ) {
    return this.service.stockMovements(user.id, id, query);
  }

  @Post('products/:id/stock-adjustments')
  adjustStock(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: StaffAdjustStockDto,
  ) {
    return this.service.adjustStock(user.id, id, dto);
  }

  @Get('orders')
  orders(@CurrentUser() user: AuthUser, @Query() query: StaffOrderQueryDto) {
    return this.service.listOrders(user.id, query);
  }

  @Get('orders/:id')
  order(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.getOrder(user.id, id);
  }

  @Patch('orders/:id/status')
  updateOrderStatus(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: StaffUpdateOrderStatusDto,
  ) {
    return this.service.updateOrderStatus(user.id, id, dto);
  }

  @Patch('orders/:id/mark-paid')
  markOrderPaid(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.markOrderPaid(user.id, id);
  }

  @Get('notifications')
  notifications(
    @CurrentUser() user: AuthUser,
    @Query() query: StaffNotificationQueryDto,
  ) {
    return this.service.listNotifications(user.id, query);
  }

  @Patch('notifications/read-all')
  markAllNotificationsRead(@CurrentUser() user: AuthUser) {
    return this.service.markAllNotificationsRead(user.id);
  }

  @Patch('notifications/:id/read')
  markNotificationRead(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.markNotificationRead(user.id, id);
  }

  @Get('profile')
  profile(@CurrentUser() user: AuthUser) {
    return this.service.profile(user.id);
  }

  @Patch('profile/password')
  changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: StaffChangePasswordDto,
  ) {
    return this.service.changePassword(user.id, dto);
  }
}
