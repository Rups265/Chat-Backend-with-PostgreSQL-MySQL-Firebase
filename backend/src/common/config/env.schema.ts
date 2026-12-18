import { z } from 'zod';

const emptyToUndefined = (value: unknown): unknown => {
  if (typeof value === 'string' && value.trim() === '') {
    return undefined;
  }
  return value;
};

export const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'production', 'test'])
      .default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    FIREBASE_PROJECT_ID: z.string().min(1, 'FIREBASE_PROJECT_ID is required'),
    FIRESTORE_EMULATOR_HOST: z.preprocess(
      emptyToUndefined,
      z.string().min(1).optional(),
    ),
    FIREBASE_CLIENT_EMAIL: z.preprocess(
      emptyToUndefined,
      z.string().email().optional(),
    ),
    FIREBASE_PRIVATE_KEY: z.preprocess(
      emptyToUndefined,
      z.string().min(1).optional(),
    ),
  })
  .superRefine((data, ctx) => {
    const hasEmulator = data.FIRESTORE_EMULATOR_HOST !== undefined;
    const hasClientEmail = data.FIREBASE_CLIENT_EMAIL !== undefined;
    const hasPrivateKey = data.FIREBASE_PRIVATE_KEY !== undefined;

    if (hasClientEmail !== hasPrivateKey) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY must both be provided together',
        path: ['FIREBASE_CLIENT_EMAIL'],
      });
    }

    if (
      data.NODE_ENV === 'production' &&
      !hasEmulator &&
      (!hasClientEmail || !hasPrivateKey)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'In production without FIRESTORE_EMULATOR_HOST, Firebase service account credentials are required',
        path: ['FIREBASE_CLIENT_EMAIL'],
      });
    }
  });

export type EnvConfig = z.infer<typeof envSchema>;

export function validateEnv(rawEnv: Record<string, unknown>): EnvConfig {
  const result = envSchema.safeParse(rawEnv);
  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Environment configuration validation failed: ${formatted}`);
  }
  return result.data;
}
