# Changelog

## 0.1.0 — initial release

- `hasHardwareAsync`, `isEnrolledAsync`, `supportedAuthenticationTypesAsync`, `getEnrolledLevelAsync`.
- `authenticateAsync` with passcode fallback, biometrics-only mode, Android security level and confirmation options; `assertAuthenticatedAsync`.
- `cancelAuthenticate` on iOS and Android.
- Typed failures: `AuthenticationError` codes and `BiometricsError`.
