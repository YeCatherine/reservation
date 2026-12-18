import { Button, Card, FormaText, LoadingState } from '@forma/ui/native';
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

/** Demo sign-in; a signed-in user goes on to their main screen. */
export default function Home() {
  const { session, ready, signIn } = useSession();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    router.replace(session.user.role === 'client' ? '/book' : '/agenda');
  }, [session]);

  if (!ready || session) return <LoadingState label="Opening your schedule" />;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.page}
    >
      <FormaText variant="heading" accessibilityRole="header">
        Sign in
      </FormaText>
      <FormaText>
        Demo accounts of the local booking service (started with
        DEMO_LOGIN=true).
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
      {error && (
        <FormaText accessibilityRole="alert" style={styles.error}>
          {error}
        </FormaText>
      )}
      <FormaText variant="caption">Version {APP_VERSION}</FormaText>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 16 },
  list: { gap: 12 },
  error: { color: '#B3261E' },
});
