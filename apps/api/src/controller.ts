import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { OrderService } from './order.service';

@Controller()
export class AppController {
  constructor(private readonly service: OrderService) {}
  @Get('health') health() { return { ok: true }; }
  @Get('stats') stats() { return this.service.stats(); }
  @Get('products') products() { return this.service.products(); }
  @Post('products') createProduct(@Body() body: Record<string, unknown>) { return this.service.createProduct(body); }
  @Patch('products/:id/stock') adjustStock(@Param('id', ParseIntPipe) id: number, @Body() body: Record<string, unknown>) { return this.service.adjustStock(id, body); }
  @Get('customers') customers() { return this.service.customers(); }
  @Post('customers') createCustomer(@Body() body: Record<string, unknown>) { return this.service.createCustomer(body); }
  @Get('orders') orders() { return this.service.orders(); }
  @Get('orders/:id') order(@Param('id', ParseIntPipe) id: number) { return this.service.order(id); }
  @Post('orders') createOrder(@Body() body: Record<string, unknown>) { return this.service.createOrder(body); }
  @Post('orders/:id/recheck') recheck(@Param('id', ParseIntPipe) id: number) { return this.service.recheck(id); }
  @Post('orders/:id/complete') complete(@Param('id', ParseIntPipe) id: number) { return this.service.complete(id); }
  @Post('orders/:id/cancel') cancel(@Param('id', ParseIntPipe) id: number) { return this.service.cancel(id); }
}
