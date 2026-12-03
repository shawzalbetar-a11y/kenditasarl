/** Seed endpoints are manual development tools, never build-time or production routes. */
export function allowLocalSeed(request: Request): boolean {
  return process.env.NODE_ENV === 'development'
    && (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '').startsWith('demo-')
    && ['localhost', '127.0.0.1', '[::1]'].includes(new URL(request.url).hostname)
    && /^(localhost|127\.0\.0\.1):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || '')
    && /^(localhost|127\.0\.0\.1):\d+$/.test(process.env.FIREBASE_AUTH_EMULATOR_HOST || '');
}
