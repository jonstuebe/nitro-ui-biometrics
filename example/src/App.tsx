import { useCallback, useMemo, useState } from 'react'
import {
  ScrollView,
  ScrollViewContent,
  TapGestureRecognizer,
  Text,
  useColorScheme,
  useSafeAreaInsets,
  View,
} from 'nitro-ui-renderer'
import {
  type AuthenticateOptions,
  assertAuthenticatedAsync,
  authenticateAsync,
  BiometricsError,
  cancelAuthenticate,
  getEnrolledLevelAsync,
  hasHardwareAsync,
  isEnrolledAsync,
  supportedAuthenticationTypesAsync,
} from 'nitro-ui-biometrics'

const describe = (error: unknown): string =>
  error instanceof BiometricsError ? `${error.code} (${error.message})` : String(error)

function Button({ label, disabled, onPress }: { label: string; disabled?: boolean; onPress: () => void }) {
  const gestures = useMemo(() => {
    const gesture = new TapGestureRecognizer()
    gesture.onTap = onPress
    return [gesture]
  }, [onPress])
  return (
    <View
      layout={{ paddingVertical: 12, paddingHorizontal: 20, alignItems: 'center' }}
      style={{ cornerRadius: 12, background: 'rgba(120, 120, 128, 0.16)', opacity: disabled ? 0.5 : 1 }}
      gestureRecognizers={disabled ? [] : gestures}
    >
      <Text fontSize={17} color={0x007affff}>{label}</Text>
    </View>
  )
}

export function App() {
  const colorScheme = useColorScheme()
  const insets = useSafeAreaInsets()
  const [lines, setLines] = useState<string[]>([])
  const [open, setOpen] = useState(0)
  // Newest first, so two prompts' outcomes both stay on screen.
  const log = useCallback((line: string) => setLines((lines) => [line, ...lines].slice(0, 8)), [])

  const prompt = useCallback(
    (label: string, options: AuthenticateOptions) => {
      setOpen((n) => n + 1)
      return authenticateAsync(options)
        .then(
          (result) => log(result.success ? `${label}: authenticated.` : `${label}: ${result.error}${result.message ? ` (${result.message})` : ''}`),
          (error) => log(`${label}: threw ${describe(error)}`),
        )
        .finally(() => setOpen((n) => n - 1))
    },
    [log],
  )

  const checkDevice = useCallback(async () => {
    try {
      const [hardware, enrolled, types, level] = await Promise.all([
        hasHardwareAsync(),
        isEnrolledAsync(),
        supportedAuthenticationTypesAsync(),
        getEnrolledLevelAsync(),
      ])
      log(`Hardware: ${hardware ? 'yes' : 'no'}. Enrolled: ${enrolled ? 'yes' : 'no'}. Types: ${types.length === 0 ? 'none' : types.join(', ')}. Level: ${level}.`)
    } catch (error) {
      log(`Check failed: ${describe(error)}`)
    }
  }, [log])

  const authenticate = useCallback(() => prompt('Authenticate', { promptMessage: 'Sign in to the Biometrics example' }), [prompt])
  const biometricsOnly = useCallback(
    () =>
      prompt('Biometrics only', {
        promptMessage: 'Sign in with biometrics only',
        disableDeviceFallback: true,
        cancelLabel: 'Not now',
        fallbackLabel: 'Use a password',
      }),
    [prompt],
  )
  const strongOnly = useCallback(
    () =>
      prompt('Strong biometrics', {
        promptMessage: 'Sign in with a Class 3 biometric',
        disableDeviceFallback: true,
        biometricsSecurityLevel: 'strong',
        requireConfirmation: false,
      }),
    [prompt],
  )
  // The system prompt covers the app, so this cancels it from code after a delay.
  const cancelAfterDelay = useCallback(() => {
    prompt('Cancel after 3 s', { promptMessage: 'This closes itself in 3 seconds' })
    setTimeout(() => {
      cancelAuthenticate().then(() => log('Sent cancelAuthenticate.'))
    }, 3000)
  }, [prompt, log])
  // The second prompt resolves at once with appCancel; the first stays open.
  const twoPrompts = useCallback(() => {
    prompt('First of two', { promptMessage: 'The first of two prompts' })
    prompt('Second of two', { promptMessage: 'The second of two prompts' })
  }, [prompt])
  const assertAuthenticated = useCallback(() => {
    setOpen((n) => n + 1)
    assertAuthenticatedAsync({ promptMessage: 'Sign in (throws on failure)' })
      .then(
        () => log('assertAuthenticatedAsync: authenticated.'),
        (error) => log(`assertAuthenticatedAsync: threw ${describe(error)}`),
      )
      .finally(() => setOpen((n) => n - 1))
  }, [log])

  const idle = open === 0
  const label = colorScheme === 'dark' ? 'white' : 'black'
  return (
    <ScrollView layout={{ flex: 1 }}>
      <ScrollViewContent layout={{ paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20, paddingHorizontal: 20, gap: 10 }}>
        <Text fontSize={28} color={label}>Biometrics</Text>
        <Text fontSize={15} color={0x8e8e93ff}>
          Face ID, Touch ID or the passcode on iOS; BiometricPrompt on Android. Outcomes appear below, newest first.
        </Text>
        <View layout={{ marginVertical: 6, gap: 4 }}>
          {(lines.length === 0 ? ['Nothing checked yet.'] : lines).map((line, index) => (
            <Text key={`${index}-${line}`} fontSize={15} color={index === 0 ? label : 0x8e8e93ff}>{line}</Text>
          ))}
          {idle ? null : <Text fontSize={15} color={0x8e8e93ff}>Prompt open…</Text>}
        </View>
        <Button label="Check the device" disabled={!idle} onPress={checkDevice} />
        <Button label="Authenticate" disabled={!idle} onPress={authenticate} />
        <Button label="Biometrics only" disabled={!idle} onPress={biometricsOnly} />
        <Button label="Strong biometrics only" disabled={!idle} onPress={strongOnly} />
        <Button label="Authenticate, cancel after 3 s" disabled={!idle} onPress={cancelAfterDelay} />
        <Button label="Open two prompts (second fails)" disabled={!idle} onPress={twoPrompts} />
        <Button label="assertAuthenticatedAsync" disabled={!idle} onPress={assertAuthenticated} />
      </ScrollViewContent>
    </ScrollView>
  )
}
