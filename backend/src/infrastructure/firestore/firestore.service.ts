import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import {
  type App,
  cert,
  deleteApp,
  getApps,
  initializeApp,
} from 'firebase-admin/app';
import {
  type CollectionReference,
  type Firestore,
  getFirestore,
  type Transaction,
} from 'firebase-admin/firestore';
import { AppConfigService } from '../../common/config/app-config.service';
import { lastSeenConverter } from './converters/last-seen.converter';
import { messageConverter } from './converters/message.converter';
import {
  type LastSeenDocument,
  type MessageDocument,
} from './firestore.types';

const FIREBASE_APP_NAME = 'fintech-chat-backend';

@Injectable()
export class FirestoreService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(FirestoreService.name);
  private app: App | null = null;
  private firestore: Firestore | null = null;

  constructor(private readonly config: AppConfigService) {}

  onModuleInit(): void {
    const emulatorHost = this.config.firestoreEmulatorHost;
    if (emulatorHost !== undefined) {
      process.env['FIRESTORE_EMULATOR_HOST'] = emulatorHost;
    }

    const existingApp = getApps().find(
      (candidate) => candidate.name === FIREBASE_APP_NAME,
    );

    if (existingApp !== undefined) {
      this.app = existingApp;
    } else {
      const clientEmail = this.config.firebaseClientEmail;
      const privateKey = this.config.firebasePrivateKey;
      const projectId = this.config.firebaseProjectId;

      if (
        emulatorHost === undefined &&
        clientEmail !== undefined &&
        privateKey !== undefined
      ) {
        this.app = initializeApp(
          {
            credential: cert({
              projectId,
              clientEmail,
              privateKey,
            }),
            projectId,
          },
          FIREBASE_APP_NAME,
        );
      } else {
        this.app = initializeApp({ projectId }, FIREBASE_APP_NAME);
      }
    }

    this.firestore = getFirestore(this.app);

    if (emulatorHost !== undefined) {
      this.logger.log(
        `Firestore initialized in Emulator mode (${emulatorHost}) for project "${this.config.firebaseProjectId}"`,
      );
    } else {
      this.logger.log(
        `Firestore initialized for project "${this.config.firebaseProjectId}"`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.app !== null) {
      await deleteApp(this.app);
      this.app = null;
      this.firestore = null;
      this.logger.log('Disconnected Firebase Admin app');
    }
  }

  get db(): Firestore {
    if (this.firestore === null) {
      throw new Error('FirestoreService has not been initialized yet');
    }
    return this.firestore;
  }

  messagesCollection(chatId: string): CollectionReference<MessageDocument> {
    return this.db
      .collection('chats')
      .doc(chatId)
      .collection('messages')
      .withConverter(messageConverter);
  }

  lastSeenCollection(chatId: string): CollectionReference<LastSeenDocument> {
    return this.db
      .collection('chats')
      .doc(chatId)
      .collection('lastSeen')
      .withConverter(lastSeenConverter);
  }

  runTransaction<T>(
    updateFunction: (transaction: Transaction) => Promise<T>,
  ): Promise<T> {
    return this.db.runTransaction(updateFunction);
  }

  async healthCheck(): Promise<boolean> {
    try {
      await this.db.listCollections();
      return true;
    } catch (error: unknown) {
      this.logger.error(
        'Firestore health check failed',
        error instanceof Error ? error.stack : undefined,
      );
      return false;
    }
  }
}
