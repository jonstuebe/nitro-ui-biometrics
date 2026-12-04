import { Biometrics as NativeBiometrics } from './Biometrics.nitro'
import type {
  AuthenticateOptions,
  AuthenticationError,
  AuthenticationType,
  BiometricsSecurityLevel,
  SecurityLevel,
} from './Biometrics.nitro'

export type {
  AuthenticateOptions,
  AuthenticationError,
  AuthenticationType,
  BiometricsSecurityLevel,
  SecurityLevel,
}

/** Every `AuthenticationError` code, for exhaustive checks and lookups. */
export const AUTHENTICATION_ERRORS: readonly AuthenticationError[] = [
  'userCancel',
  'systemCancel',
  'appCancel',
  'userFallback',
  'notEnrolled',
  'notAvailable',
  'lockout',
  'passcodeNotSet',
  'authenticationFailed',
  'timeout',
  'unableToProcess',
  'noSpace',
  'invalidContext',
  'unknown',
]

/**
 * How `authenticateAsync` ended. When `success` is false, `error` says why
 * and `message` carries the platform's own description, when it gave one.
 */
export type AuthenticateResult =
  | { success: true }
  | { success: false; error: AuthenticationError; message?: string }

/**
 * Thrown by `authenticateAsync` only when the prompt can't be shown at all,
 * as when there's no screen to show it over (`code` is `notAvailable`), and
 * by `assertAuthenticatedAsync` for any failure.
 */
export class BiometricsError extends Error {
  readonly code: AuthenticationError

  constructor(code: AuthenticationError, message?: string) {
    super(message ?? `Biometric authentication failed: ${code}.`)
    this.name = 'BiometricsError'
    this.code = code
  }
}

let native: NativeBiometrics | undefined
const getNative = (): NativeBiometrics => (native ??= new NativeBiometrics())

/**
 * Nitro prefixes the native message with the method on iOS; on Android it's
 * the exception's whole description, class name and stack trace included.
 */
const nativeReason = (error: unknown): string =>
  (error instanceof Error ? error.message : String(error))
    .split('\n')[0]!
    .replace(/^Biometrics\.\w+\(\.\.\.\):\s*/, '')
    .replace(/^[\w.$]+(Exception|Error):\s*/, '')

const call = <T>(fn: () => T): Promise<T> => {
  try {
    return Promise.resolve(fn())
  } catch (error) {
    return Promise.reject(new BiometricsError('unknown', nativeReason(error)))
  }
}

/** Whether the device has biometric hardware, enrolled or not. */
export function hasHardwareAsync(): Promise<boolean> {
  return call(() => getNative().hasHardware())
}

/**
 * Whether a biometric is enrolled and usable. On iOS it stays true while
 * biometrics are locked out after too many failed attempts.
 */
export function isEnrolledAsync(): Promise<boolean> {
  return call(() => getNative().isEnrolled())
}

/** The kinds of biometric the device has. Empty without hardware. Optic ID counts as `iris`. */
export function supportedAuthenticationTypesAsync(): Promise<AuthenticationType[]> {
  return call(() => getNative().supportedAuthenticationTypes())
}

/**
 * The strongest authentication set up on the device: `none`, a passcode,
 * PIN or pattern only (`secret`), or a weak (Android Class 2) or strong
 * (Class 3) biometric. Every iOS biometric is `biometricStrong`.
 */
export function getEnrolledLevelAsync(): Promise<SecurityLevel> {
  return call(() => getNative().getEnrolledLevel())
}

/**
 * Shows the system prompt and resolves when it closes. Failures resolve
 * with `{ success: false, error }` rather than rejecting. One prompt opens at
 * a time: a second call while one is open resolves at once with `appCancel`.
 */
export async function authenticateAsync(options: AuthenticateOptions = {}): Promise<AuthenticateResult> {
  let result
  try {
    result = await getNative().authenticate(options)
  } catch (error) {
    throw new BiometricsError('notAvailable', nativeReason(error))
  }
  if (result.success) return { success: true }
  const failure: AuthenticateResult = { success: false, error: result.error ?? 'unknown' }
  if (result.message !== undefined) failure.message = result.message
  return failure
}

/**
 * Like `authenticateAsync`, but resolves only on success and rejects with a
 * `BiometricsError` otherwise. Handy with `try`/`catch` flows.
 */
export async function assertAuthenticatedAsync(options: AuthenticateOptions = {}): Promise<void> {
  const result = await authenticateAsync(options)
  if (!result.success) throw new BiometricsError(result.error, result.message)
}

/**
 * Closes the open prompt; its `authenticateAsync` resolves with `appCancel`.
 * Does nothing when no prompt is open. On Android before 11, the screen lock
 * confirmation screen can't be closed this way, but its result is dropped.
 */
export function cancelAuthenticate(): Promise<void> {
  return call(() => getNative().cancelAuthenticate())
}
