import { Button, Card, FormaText, Input, LoadingState } from '@forma/ui/native';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSession } from '../src/useSession';
import { APP_VERSION } from '../src/version';

const ACCOUNTS = [
  { handle: 'client1', label: 'Client One', role: 'client' },
  { handle: 'client2', label: 'Client Two', role: 'client' },
  { handle: 'provider1', label: 'Provider A', role: 'provider' },
  { handle: 'provider2', label: 'Provider B', role: 'provider' },
] as const;

/**
 * Sign in with handle and password, or create a client account; the demo
 * accounts below work on a local API started with DEMO_LOGIN=true. A
 * signed-in user goes on to their main screen.
 */
export default function Home() {
  const { session, ready, signIn, signInWithPassword, register } = useSession();
  const [registering, setRegistering] = useState(false);
  const [handle, setHandle] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    router.replace(session.user.role === 'client' ? '/book' : '/agenda');
  }, [session]);

  if (!ready || session) return <LoadingState label="Opening your schedule" />;

  const submit = async () => {
    setBusy(true);
    setError(null);
    const message = registering
      ? await register({ handle, displayName, password })
      : await signInWithPassword(handle, password);
    setBusy(false);
    if (message) setError(message);
    else setPassword('');
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
    >
      <FormaText variant="heading" accessibilityRole="header">
        {registering ? 'Create an account' : 'Sign in'}
      </FormaText>
      <Card>
        <View style={styles.list}>
          {registering && (
            <Input
              label="Your name"
              value={displayName}
              onChangeText={setDisplayName}
              autoComplete="name"
              textContentType="name"
              maxLength={80}
            />
          )}
          <Input
            label="Handle"
            value={handle}
            onChangeText={setHandle}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            textContentType="username"
            hint={
              registering ? '3–32 lowercase letters, digits, - or _' : undefined
            }
          />
          <Input
            label="Password"
            value={password}
            onChangeText={setPassword}
            type="password"
            autoComplete={registering ? 'new-password' : 'current-password'}
            textContentType={registering ? 'newPassword' : 'password'}
            hint={registering ? 'At least 12 characters' : undefined}
            returnKeyType="go"
            onSubmitEditing={submit}
          />
          <Button onPress={submit} disabled={busy}>
            {registering ? 'Create account' : 'Sign in'}
          </Button>
          <Button
            variant="secondary"
            onPress={() => {
              setRegistering(!registering);
              setError(null);
            }}
          >
            {registering ? 'I already have an account' : 'Create an account'}
          </Button>
        </View>
      </Card>
      {error && (
        <FormaText accessibilityRole="alert" style={styles.error}>
          {error}
        </FormaText>
      )}
      <FormaText>
        Demo accounts of the local booking service (password
        local-demo-password, or one tap when it runs with DEMO_LOGIN=true):
      </FormaText>
      <Card>
        <View style={styles.list}>
          {ACCOUNTS.map((a) => (
            <Button
              key={a.handle}
              variant={a.role === 'client' ? 'primary' : 'secondary'}
              onPress={async () => setError(await signIn(a.handle))}
            >
              {`Continue as ${a.label}`}
            </Button>
          ))}
        </View>
      </Card>
      <FormaText variant="caption">Version {APP_VERSION}</FormaText>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 16 },
  list: { gap: 12 },
  error: { color: '#B3261E' },
});
