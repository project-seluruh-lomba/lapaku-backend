import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { OwnerService } from './owner.service';
import { ResubmitShopDto } from './dto/resubmit-shop.dto';
import { UpdateShopDto } from './dto/update-shop.dto';
import { UpdateShopPhotoDto } from './dto/update-shop-photo.dto';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { AdjustStockDto } from './dto/adjust-stock.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { CreateFinanceDto } from './dto/create-finance.dto';
import { UpdateFinanceDto } from './dto/update-finance.dto';
import { CreateStaffDto } from './dto/create-staff.dto';
import { UpdateStaffDto } from './dto/update-staff.dto';
import { UpdateStaffStatusDto } from './dto/update-staff-status.dto';
import { OwnerNotificationQueryDto } from './dto/notification-query.dto';

@ApiTags('Owner')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.OWNER)
@Controller('owner')
export class OwnerController {
  constructor(private service: OwnerService) {}

  @Get('me') me(@CurrentUser() user: AuthUser) {
    return this.service.me(user.id);
  }
  @Get('shop') getShop(@CurrentUser() user: AuthUser) {
    return this.service.getShop(user.id);
  }
  @Get('categories') categories(@CurrentUser() user: AuthUser) {
    return this.service.categories(user.id);
  }
  @Patch('shop') updateShop(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateShopDto,
  ) {
    return this.service.updateShop(user.id, dto);
  }
  @Patch('shop/photo') updateShopPhoto(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateShopPhotoDto,
  ) {
    return this.service.updateShopPhoto(user.id, dto.photoUrl);
  }
  @Post('shop/resubmit') resubmit(
    @CurrentUser() user: AuthUser,
    @Body() dto: ResubmitShopDto,
  ) {
    return this.service.resubmit(user.id, dto);
  }

  @Get('dashboard') dashboard(
    @CurrentUser() user: AuthUser,
    @Query('range') range?: '7d' | '30d',
  ) {
    return this.service.dashboard(user.id, range);
  }

  /** Tanda tangan upload foto produk ke Cloudinary (folder ratis/products). */
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Post('products/photo/sign')
  signProductPhoto() {
    return this.service.signProductPhotoUpload();
  }
  @Get('products') listProducts(
    @CurrentUser() user: AuthUser,
    @Query() query: any,
  ) {
    return this.service.listProducts(user.id, query);
  }
  @Get('products/:id') getProduct(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    return this.service.getProduct(user.id, id);
  }
  @Post('products') createProduct(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateProductDto,
  ) {
    return this.service.createProduct(user.id, dto);
  }
  @Patch('products/:id') updateProduct(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.service.updateProduct(user.id, id, dto);
  }
  @Patch('products/:id/stock') adjustStock(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: AdjustStockDto,
  ) {
    return this.service.adjustProductStock(user.id, id, dto);
  }
  @Get('products/:id/stock-movements') listStockMovements(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query() query: any,
  ) {
    return this.service.listStockMovements(user.id, id, query);
  }
  @Delete('products/:id') deleteProduct(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    return this.service.deleteProduct(user.id, id);
  }

  @Get('orders') listOrders(
    @CurrentUser() user: AuthUser,
    @Query() query: any,
  ) {
    return this.service.listOrders(user.id, query);
  }
  @Get('orders/:id') getOrder(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    return this.service.getOrder(user.id, id);
  }
  @Post('orders/manual') createManualOrder(
    @CurrentUser() user: AuthUser,
    @Body() dto: any,
  ) {
    return this.service.createManualOrder(user.id, dto);
  }
  @Post('pos/orders') createPosOrder(
    @CurrentUser() user: AuthUser,
    @Body() dto: any,
  ) {
    return this.service.createManualOrder(user.id, { ...dto, source: 'pos' });
  }
  @Patch('orders/:id/status') updateOrderStatus(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    return this.service.updateOrderStatus(user.id, id, dto);
  }

  @Patch('orders/:id/mark-paid')
  markOrderPaid(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.markOrderPaid(user.id, id);
  }

  @Get('finance') listFinance(
    @CurrentUser() user: AuthUser,
    @Query() query: any,
  ) {
    return this.service.listFinance(user.id, query);
  }
  @Get('finance/summary') getFinanceSummary(
    @CurrentUser() user: AuthUser,
    @Query() query: any,
  ) {
    return this.service.getFinanceSummary(user.id, query);
  }
  @Get('finance/entries') listFinanceEntries(
    @CurrentUser() user: AuthUser,
    @Query() query: any,
  ) {
    return this.service.listFinance(user.id, query);
  }
  @Post('finance') createFinance(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateFinanceDto,
  ) {
    return this.service.createFinance(user.id, dto);
  }
  @Post('finance/expenses') createFinanceExpense(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateFinanceDto,
  ) {
    return this.service.createFinance(user.id, dto);
  }
  @Patch('finance/:id') updateFinance(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateFinanceDto,
  ) {
    return this.service.updateFinance(user.id, id, dto);
  }
  @Patch('finance/expenses/:id') updateFinanceExpense(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateFinanceDto,
  ) {
    return this.service.updateFinance(user.id, id, dto);
  }
  @Delete('finance/:id') deleteFinance(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    return this.service.deleteFinance(user.id, id);
  }
  @Delete('finance/expenses/:id') deleteFinanceExpense(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    return this.service.deleteFinance(user.id, id);
  }

  @Get('staff') listStaff(@CurrentUser() user: AuthUser) {
    return this.service.listStaff(user.id);
  }
  @Get('staff/:id') getStaff(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    return this.service.getStaff(user.id, id);
  }
  @Post('staff') createStaff(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateStaffDto,
  ) {
    return this.service.createStaff(user.id, dto);
  }
  @Patch('staff/:id') updateStaff(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateStaffDto,
  ) {
    return this.service.updateStaff(user.id, id, dto);
  }
  @Patch('staff/:id/status') updateStaffStatus(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateStaffStatusDto,
  ) {
    return this.service.updateStaffStatus(user.id, id, dto);
  }
  @Post('staff/:id/reset-password') resetStaffPassword(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    return this.service.resetStaffPassword(user.id, id);
  }

  @Get('reports') reports(@CurrentUser() user: AuthUser, @Query() query: any) {
    return this.service.reports(user.id, query);
  }
  @Get('reports/sales') salesReports(
    @CurrentUser() user: AuthUser,
    @Query() query: any,
  ) {
    return this.service.reports(user.id, query);
  }
  @Get('storefront-preview') getStorefrontPreview(
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.getStorefrontPreview(user.id);
  }
  @Get('storefront-visits') storefrontVisits(@CurrentUser() user: AuthUser) {
    return this.service.storefrontVisits(user.id);
  }

  @Get('reports/export')
  exportReports(
    @CurrentUser() user: AuthUser,
    @Query() query: any,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.service.exportReports(user.id, query).then((csv: string) => {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="laporan-ratis-${query.type === 'keuangan' ? 'keuangan' : 'pesanan'}-${query.from ?? 'semua'}-${query.to ?? 'semua'}.csv"`,
      );
      return csv;
    });
  }

  @Get('notifications') notifications(
    @CurrentUser() user: AuthUser,
    @Query() query: OwnerNotificationQueryDto,
  ) {
    return this.service.listNotifications(user.id, query);
  }
  @Patch('notifications/read-all') markAllNotificationsRead(
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.markAllNotificationsRead(user.id);
  }
  @Patch('notifications/:id/read') markNotificationRead(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    return this.service.markNotificationRead(user.id, id);
  }
}
