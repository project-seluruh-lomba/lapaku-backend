import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { StorefrontService } from './storefront.service';
import { ListPublicProductsQueryDto } from './dto/list-products.dto';
import { ListPublicShopsQueryDto } from './dto/list-shops.dto';
import { RecordShopVisitDto } from './dto/record-shop-visit.dto';

@ApiTags('Public - Storefront')
@Public()
@Controller('public')
export class StorefrontController {
  constructor(private service: StorefrontService) {}

  @Get('shops')
  listShops(@Query() query: ListPublicShopsQueryDto) {
    return this.service.listShops(query);
  }

  @Get('shops/:slug')
  getShop(@Param('slug') slug: string) {
    return this.service.getShopBySlug(slug);
  }

  @Get('shops/:slug/products/:id')
  getShopProduct(@Param('slug') slug: string, @Param('id') id: string) {
    return this.service.getShopProduct(slug, id);
  }

  @Post('shops/:slug/visit')
  recordVisit(@Param('slug') slug: string, @Body() dto: RecordShopVisitDto) {
    return this.service.recordVisit(slug, dto);
  }

  @Get('products')
  listProducts(@Query() query: ListPublicProductsQueryDto) {
    return this.service.listProducts(query);
  }

  @Get('categories')
  listCategories() {
    return this.service.listCategories();
  }
}
