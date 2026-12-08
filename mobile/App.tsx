import { useCallback, useEffect, useState } from 'react';
import { StatusBar, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono/400Regular';
import type { UserInfo } from '../app/dashboard/types';
import { api, onUnauthorized, restoreSession, saveSession } from './src/api';
import Auth from './src/Auth';
import Dashboard from './src/Dashboard';
import { clearReminderNotifications } from './src/reminderNotifications';
import { Button, ErrorMessage, Skeleton, ThemeProvider, Txt, useTheme } from './src/ui';

function removeDeviceReminders() {
  void clearReminderNotifications().catch(() => console.warn('Could not clear Planforio reminders.'));
}

function Application() {
  const { colors, dark } = useTheme();
  const [user, setUser] = useState<UserInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [fonts, fontError] = useFonts({ Inter: Inter_400Regular, InterMedium: Inter_500Medium, InterSemiBold: Inter_600SemiBold, JetBrainsMono: JetBrainsMono_400Regular });
  const signedIn = useCallback(async () => {
    const result = await api<{ user: UserInfo }>('/api/auth/me');
    setUser(result.user);
  }, []);
  const restore = useCallback(async () => {
    setLoading(true); setError('');
    try {
      if (await restoreSession()) await signedIn();
      else removeDeviceReminders();
    }
    catch (e) { setError((e as Error).message); }
    finally { setLoading(false); }
  }, [signedIn]);
  useEffect(() => {
    onUnauthorized(() => { setUser(null); removeDeviceReminders(); });
    // Startup synchronizes persisted credentials with the remote session.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void restore();
    return () => onUnauthorized(() => {});
  }, [restore]);
  async function signOut() {
    await saveSession(null);
    setUser(null); setError('');
    removeDeviceReminders();
  }
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
    <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
    {!fonts && !fontError ? <View accessibilityLabel="Loading fonts" style={{ flex: 1, backgroundColor: colors.background }} />
      : loading ? <View style={{ padding: 16 }}><Skeleton /></View>
        : error ? <View style={{ padding: 16, gap: 12 }}><ErrorMessage message={error} retry={() => void restore()} /><Button onPress={() => void signOut()}>Back to sign in</Button></View>
          : fontError ? <View style={{ padding: 16 }}><Txt>Could not load the app fonts. Please restart Planforio.</Txt></View>
            : user ? <Dashboard key={user.id} user={user} onSignOut={signOut} /> : <Auth onSignedIn={signedIn} />}
  </SafeAreaView>;
}
export default function App() {
  return <SafeAreaProvider><ThemeProvider><Application /></ThemeProvider></SafeAreaProvider>;
}
