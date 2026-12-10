import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';
import { IvrOperationsController } from './ivr-operations.controller';
import { VoiceBotController } from './voice-bot.controller';
import { VoiceBotService } from './voice-bot.service';
import { ExotelSyncService } from './exotel-sync.service';

@Module({
  imports: [PrismaModule, WhatsAppModule],
  controllers: [VoiceBotController, IvrOperationsController],
  providers: [VoiceBotService, ExotelSyncService],
  exports: [ExotelSyncService],
})
export class VoiceBotModule {}
