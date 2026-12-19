import { FormaProvider, ToastProvider } from '@forma/ui/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider } from '../src/session';

export default function RootLayout() {
  const scheme = useColorScheme();
  return (
    <SafeAreaProvider>
      <FormaProvider
        brand="reservation"
        mode={scheme === 'dark' ? 'dark' : 'light'}
      >
        <ToastProvider>
          <SessionProvider>
            <StatusBar style="auto" />
            <Stack>
              <Stack.Screen name="index" options={{ title: 'Scheduling' }} />
              <Stack.Screen name="book" options={{ title: 'Book a visit' }} />
              <Stack.Screen name="assistant" options={{ title: 'Assistant' }} />
              <Stack.Screen name="agenda" options={{ title: 'Agenda' }} />
            </Stack>
          </SessionProvider>
        </ToastProvider>
      </FormaProvider>
    </SafeAreaProvider>
  );
}
