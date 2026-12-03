// Explicitly isolated local runner: never inherits production Firebase identities.
import { spawn } from 'node:child_process';
const mode = process.argv[2] || 'dev';
const label = process.argv[3] || 'before';
const env = { ...process.env,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'demo-kenditasarla-rules', GCLOUD_PROJECT: 'demo-kenditasarla-rules',
  NEXT_PUBLIC_FIREBASE_API_KEY: 'fake-api-key', NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: 'localhost',
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: 'demo-kenditasarla-rules.appspot.com',
  NEXT_PUBLIC_FIREBASE_APP_ID: 'demo-app', NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: '123456',
  FIRESTORE_EMULATOR_HOST: '127.0.0.1:18080', FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:19099',
  NEXT_PUBLIC_FIREBASE_EMULATOR: '1', NEXT_PUBLIC_CHECKOUT_EMULATOR: '1',
  FIREBASE_SERVICE_ACCOUNT_KEY: '', GOOGLE_APPLICATION_CREDENTIALS: '',
  MOCK_CLOUDINARY: '1', NEXT_TELEMETRY_DISABLED: '1',
  PHASE09A1_DIST_DIR: `.next-phase09a1-${mode === 'dev' ? 'dev' : label}`,
};
const args = mode === 'build' ? ['build'] : [mode, '-p', mode === 'dev' ? '3100' : label === 'before' ? '3101' : '3102', '-H', 'localhost'];
const child = spawn(process.execPath, ['node_modules/next/dist/bin/next', ...args], { env, stdio: 'inherit', windowsHide: true });
child.on('exit', code => process.exit(code || 0));
process.on('SIGINT', () => child.kill());
