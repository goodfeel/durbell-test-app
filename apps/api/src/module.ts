import { Module } from '@nestjs/common';
import { DbService } from './db.service';
import { OrderService } from './order.service';
import { AppController } from './controller';

@Module({ controllers: [AppController], providers: [DbService, OrderService] })
export class AppModule {}
