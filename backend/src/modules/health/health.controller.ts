import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { type Response } from 'express';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { FirestoreService } from '../../infrastructure/firestore/firestore.service';

interface HealthCheckPayload {
  readonly status: 'ok' | 'degraded';
  readonly timestamp: string;
  readonly services: {
    readonly database: 'up' | 'down';
    readonly firestore: 'up' | 'down';
  };
}

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly firestore: FirestoreService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Check PostgreSQL and Firestore connectivity' })
  @ApiResponse({ status: 200, description: 'All backing services are healthy' })
  @ApiResponse({
    status: 503,
    description: 'One or more backing services are unavailable',
  })
  async check(@Res() res: Response): Promise<void> {
    const [dbUp, firestoreUp] = await Promise.all([
      this.prisma.healthCheck(),
      this.firestore.healthCheck(),
    ]);

    const healthy = dbUp && firestoreUp;
    const payload: HealthCheckPayload = {
      status: healthy ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      services: {
        database: dbUp ? 'up' : 'down',
        firestore: firestoreUp ? 'up' : 'down',
      },
    };

    res
      .status(healthy ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE)
      .json(payload);
  }
}
