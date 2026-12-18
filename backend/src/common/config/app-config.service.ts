import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { type EnvConfig } from './env.schema';

@Injectable()
export class AppConfigService {
  constructor(private readonly configService: ConfigService<EnvConfig, true>) {}

  get nodeEnv(): EnvConfig['NODE_ENV'] {
    return this.configService.get('NODE_ENV', { infer: true });
  }

  get port(): number {
    return this.configService.get('PORT', { infer: true });
  }

  get databaseUrl(): string {
    return this.configService.get('DATABASE_URL', { infer: true });
  }

  get firebaseProjectId(): string {
    return this.configService.get('FIREBASE_PROJECT_ID', { infer: true });
  }

  get firestoreEmulatorHost(): string | undefined {
    return this.configService.get('FIRESTORE_EMULATOR_HOST', { infer: true });
  }

  get firebaseClientEmail(): string | undefined {
    return this.configService.get('FIREBASE_CLIENT_EMAIL', { infer: true });
  }

  get firebasePrivateKey(): string | undefined {
    const rawKey = this.configService.get('FIREBASE_PRIVATE_KEY', {
      infer: true,
    });
    return rawKey?.replace(/\\n/g, '\n');
  }

  get isProduction(): boolean {
    return this.nodeEnv === 'production';
  }
}
