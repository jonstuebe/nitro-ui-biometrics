# nitro-ui-biometrics

Biometric authentication for NitroUI apps on iOS, Android and macOS: Face ID, Touch ID, fingerprint and the device passcode.

It uses `LocalAuthentication` (`LAContext`) on iOS and macOS and androidx `BiometricPrompt` on Android, with an API modeled on `expo-local-authentication`.

## Platforms

| Platform | Minimum | Backed by |
| --- | --- | --- |
| iOS | 16.0 | `LAContext` (Face ID, Touch ID, Optic ID, device passcode) |
| Android | API 26 (8.0) | `androidx.biometric:biometric` 1.1.0 (`BiometricPrompt`, `BiometricManager`) |
| macOS | 13.0 | `LAContext` (Touch ID, login password) |

Requires `nitro-core` and `nitro-ui-renderer` (NitroUI 0.3 or newer).

## Install

```sh
bun add nitro-ui-biometrics
# or
npm install nitro-ui-biometrics
```

Then prepare the native projects and rebuild the app:

```sh
bun run nitro-ui prepare
```

`nitro-ui prepare` links the module because its `nitro.json` declares `"environment": "bare"`. The Android dependency on `androidx.biometric` comes from the package's `android/build.gradle` and is applied for you.

## Native setup

### iOS: `Info.plist`

Add a Face ID usage description to `ios/<App>/Info.plist`. Without it, iOS would crash the app on the first Face ID prompt; this package checks for the key and resolves `authenticateAsync` with `notAvailable` instead.

```xml
<key>NSFaceIDUsageDescription</key>
<string>Sign in with Face ID.</string>
```

No entitlement is needed.

### Android: `AndroidManifest.xml`

Add the biometric permission to `android/app/src/main/AndroidManifest.xml`. It is a normal permission, granted at install, so there is nothing to request at runtime.

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <uses-permission android:name="android.permission.USE_BIOMETRIC" />
  <!-- ... -->
</manifest>
```

No activity initializer or delegate subscriber is needed.

## Usage

```ts
import {
  authenticateAsync,
  getEnrolledLevelAsync,
  hasHardwareAsync,
  isEnrolledAsync,
} from 'nitro-ui-biometrics'

async function unlock() {
  if (!(await hasHardwareAsync()) || !(await isEnrolledAsync())) {
    // Offer your own sign-in, or let authenticateAsync fall back to the passcode.
  }

  const result = await authenticateAsync({
    promptMessage: 'Unlock your notes',
    cancelLabel: 'Not now',
  })

  if (result.success) {
    // Authenticated.
  } else if (result.error === 'userCancel') {
    // The person closed the prompt.
  } else {
    console.warn(result.error, result.message)
  }
}
```

If you prefer exceptions:

```ts
import { assertAuthenticatedAsync, BiometricsError } from 'nitro-ui-biometrics'

try {
  await assertAuthenticatedAsync({ promptMessage: 'Confirm payment', disableDeviceFallback: true })
} catch (error) {
  if (error instanceof BiometricsError && error.code === 'lockout') {
    // Too many failed attempts.
  }
}
```

## API

### `hasHardwareAsync(): Promise<boolean>`

Whether the device has biometric hardware, enrolled or not.

### `isEnrolledAsync(): Promise<boolean>`

Whether a biometric is enrolled and usable. On iOS it stays `true` while biometrics are locked out after failed attempts.

### `supportedAuthenticationTypesAsync(): Promise<AuthenticationType[]>`

The kinds of biometric the device has: `'fingerprint' | 'facialRecognition' | 'iris'`. Empty without hardware. Optic ID (Vision Pro) is reported as `iris`.

### `getEnrolledLevelAsync(): Promise<SecurityLevel>`

The strongest authentication set up on the device:

| `SecurityLevel` | Meaning |
| --- | --- |
| `'none'` | No passcode, PIN, pattern or biometric. |
| `'secret'` | A passcode, PIN or pattern only. |
| `'biometricWeak'` | A Class 2 (weak) biometric. Android only. |
| `'biometricStrong'` | A Class 3 (strong) biometric. Every iOS biometric. |

### `authenticateAsync(options?: AuthenticateOptions): Promise<AuthenticateResult>`

Shows the system prompt and resolves when it closes:

```ts
type AuthenticateResult =
  | { success: true }
  | { success: false; error: AuthenticationError; message?: string }
```

Failures resolve rather than reject; `message` is the platform's own description. It rejects with a `BiometricsError` (`code: 'notAvailable'`) only when there is no screen to show the prompt over.

One prompt opens at a time: a second call while one is open resolves at once with `appCancel`, and the first prompt stays open.

`AuthenticateOptions`:

| Option | Type | Platforms | Description |
| --- | --- | --- | --- |
| `promptMessage` | `string` | both | The reason on iOS, the title on Android. Defaults to `"Authenticate"`. |
| `cancelLabel` | `string` | both | The cancel button's label. On Android it only shows with `disableDeviceFallback`. |
| `disableDeviceFallback` | `boolean` | both | Biometrics only, no fallback to the device passcode. Defaults to `false`. On iOS the fallback button then resolves with `userFallback`, for your app to offer its own sign-in. |
| `fallbackLabel` | `string` | iOS, Android 9–10 | iOS: the fallback button's label after a failed attempt; an empty string hides it. Android 9 and 10 with `biometricsSecurityLevel: 'strong'`: the button that opens the screen lock. |
| `biometricsSecurityLevel` | `'weak' \| 'strong'` | Android | `strong` accepts Class 3 biometrics only; `weak` accepts Class 2 too. Defaults to `weak`. |
| `requireConfirmation` | `boolean` | Android | Ask for a tap after a passive biometric (face). Defaults to `true`. |

### `assertAuthenticatedAsync(options?: AuthenticateOptions): Promise<void>`

Like `authenticateAsync`, but resolves only on success and rejects with a `BiometricsError` carrying the failure's `code` otherwise.

### `cancelAuthenticate(): Promise<void>`

Closes the open prompt; its `authenticateAsync` resolves with `appCancel`. Does nothing when no prompt is open.

### `AuthenticationError`

The `error` of a failed result, and the `code` of a `BiometricsError`:

| Code | When |
| --- | --- |
| `userCancel` | The person dismissed the prompt. |
| `systemCancel` | The system closed it, as when the app went to the background. |
| `appCancel` | `cancelAuthenticate()` closed it, or another prompt was already open. |
| `userFallback` | iOS, with `disableDeviceFallback`: the person tapped the fallback button. |
| `notEnrolled` | No biometric is enrolled. |
| `notAvailable` | No hardware, it's busy, Face ID is off for the app, or `NSFaceIDUsageDescription` is missing. |
| `lockout` | Too many failed attempts; biometrics are locked until the passcode is entered. |
| `passcodeNotSet` | The device has no passcode or screen lock. |
| `authenticationFailed` | iOS: the person didn't match. Android's prompt retries instead, then locks out. |
| `timeout` | Android: the prompt waited too long for a biometric. |
| `unableToProcess` | Android: the sensor couldn't read the biometric. |
| `noSpace` | Android: not enough storage to finish. |
| `invalidContext` | iOS: the authentication context was invalidated. |
| `unknown` | Anything else; see `message`. |

`AUTHENTICATION_ERRORS` lists every code.

### `class BiometricsError extends Error`

Has a `code: AuthenticationError`. Thrown by `assertAuthenticatedAsync`, and by the other functions when the native call fails.

### Exported types

`AuthenticateOptions`, `AuthenticateResult`, `AuthenticationError`, `AuthenticationType`, `BiometricsSecurityLevel`, `SecurityLevel`.

## Platform differences and known limitations

- **Device passcode fallback.** By default both platforms let the person use the device passcode, PIN or pattern. On Android, when no biometric is usable (none enrolled, hardware busy, sensor errors), the prompt goes straight to the screen lock instead of failing.
- **Android 9 and 10 with `strong`.** `BIOMETRIC_STRONG | DEVICE_CREDENTIAL` isn't supported there, so, as Expo does, the prompt accepts strong biometrics only and its negative button (labelled with `fallbackLabel`, default "Use screen lock") opens the screen lock confirmation.
- **Android before 11.** The screen lock fallback is the keyguard's confirmation screen. `cancelAuthenticate()` can't close it; the call still resolves with `appCancel` and the screen's later result is dropped.
- **Android `cancelLabel`.** The negative button only exists with `disableDeviceFallback` (or the Android 9–10 case above); otherwise the system shows its own controls.
- **Failed matches.** iOS resolves with `authenticationFailed`; Android's prompt lets the person retry and eventually resolves with `lockout`.
- **Face recognition on Android.** `supportedAuthenticationTypesAsync` detects face hardware from system features (`android.hardware.biometrics.face`, and Samsung's own), which some vendors don't declare.
- **iOS Simulator.** Use Features → Face ID / Touch ID → Enrolled, and Matching / Non-matching Face to drive the prompt.
- Physical-device testing of every path is still pending; please report issues.

## Expo equivalent

This is the NitroUI counterpart of [`expo-local-authentication`](https://docs.expo.dev/versions/latest/sdk/local-authentication/). The function names match (`hasHardwareAsync`, `isEnrolledAsync`, `supportedAuthenticationTypesAsync`, `getEnrolledLevelAsync`, `authenticateAsync`, `cancelAuthenticate`), and so do the options. The differences:

- `AuthenticationType` and `SecurityLevel` are string unions, not numeric enums.
- A failed result has `error` and `message` instead of `error` and `warning`.
- `cancelAuthenticate` works on iOS as well as Android.
- `assertAuthenticatedAsync` and `BiometricsError` are additions.

## License

MIT © 2026 Jon Stuebe
