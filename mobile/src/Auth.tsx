import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { Lock, Mail } from 'lucide-react-native';
import { ApiError, api, saveSession } from './api';
import { Brand, Button, ErrorMessage, Field, Panel, Pattern, ThemeToggle, Txt, s, useTheme } from './ui';

type Screen = 'login' | 'signup' | 'verify-otp' | 'forgot-password' | 'reset-password';
const titles: Record<Screen, string> = { login: 'Sign in to Planforio', signup: 'Create your account',
  'verify-otp': 'Verify your email', 'forgot-password': 'Forgot password?', 'reset-password': 'Reset your password' };

export default function Auth({ onSignedIn }: { onSignedIn: () => Promise<void> }) {
  const { colors } = useTheme();
  const [screen, setScreen] = useState<Screen>('login');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  function navigate(next: Screen) { setScreen(next); setError(''); setMessage(''); setPassword(''); setOtp(''); }

  async function submit() {
    if (busy) return;
    setError(''); setMessage(''); setBusy(true);
    try {
      const body = screen === 'login' ? { email: email.trim(), password }
        : screen === 'signup' ? { name: name.trim(), email: email.trim(), password }
          : screen === 'verify-otp' ? { email: email.trim(), otp }
            : screen === 'reset-password' ? { email: email.trim(), otp, password } : { email: email.trim() };
      const result = await api<{ success: boolean; token?: string; message?: string }>('/api/auth/' + screen, 'POST', body);
      if (screen === 'login' || screen === 'verify-otp') {
        if (!result.token) throw new Error('The server needs the mobile session update. Deploy the backend changes first.');
        await saveSession(result.token);
        await onSignedIn();
      } else if (screen === 'signup') {
        navigate('verify-otp'); setMessage('A verification code has been sent to your email.');
      } else if (screen === 'forgot-password') {
        navigate('reset-password'); setMessage(result.message ?? 'Check your inbox for a reset code.');
      } else { navigate('login'); setMessage('Password updated. Sign in with your new password.'); }
    } catch (e) {
      if (e instanceof ApiError && e.data.unverified) { navigate('verify-otp'); setMessage(e.message); }
      else setError((e as Error).message);
    } finally { setBusy(false); }
  }
  async function resend() {
    setBusy(true); setError('');
    try {
      const result = await api<{ message: string }>('/api/auth/resend-otp', 'POST', { email: email.trim() });
      setMessage(result.message);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[s.flex, { backgroundColor: colors.background }]}>
    <Pattern />
    <View style={[s.between, { minHeight: 48, paddingHorizontal: 16, borderBottomWidth: 1, borderColor: colors.border, backgroundColor: colors.card }]}><Brand iconOnly /><ThemeToggle /></View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 16 }}>
      <Panel style={{ width: '100%', maxWidth: 448, alignSelf: 'center', padding: 16, gap: 16 }}>
        <Txt accessibilityRole="header" size={20} bold style={s.title}>{titles[screen]}</Txt>
        <ErrorMessage message={error} />
        {message ? <Txt accessibilityLiveRegion="polite" muted>{message}</Txt> : null}
        {screen === 'signup' && <Field label="Full name" value={name} onChangeText={setName} autoComplete="name" placeholder="Your name" />}
        <Field icon={Mail} label="Email address" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" placeholder="name@example.com" />
        {(screen === 'verify-otp' || screen === 'reset-password') && <Field label="Verification code" value={otp} onChangeText={setOtp} keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} placeholder="000000" />}
        {(screen === 'login' || screen === 'signup' || screen === 'reset-password') && <>
          <Field icon={Lock} label={screen === 'reset-password' ? 'New password' : 'Password'} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none"
            trailing={screen === 'login' && <Pressable accessibilityRole="button" disabled={busy} onPress={() => navigate('forgot-password')}><Txt muted>Forgot password?</Txt></Pressable>}
            autoComplete={screen === 'login' ? 'current-password' : 'new-password'} placeholder="••••••••" onSubmitEditing={() => void submit()} />
          {screen !== 'login' && <Txt muted size={12}>At least 8 characters, including a letter and a number.</Txt>}
        </>}
        <Button primary disabled={busy} onPress={() => void submit()}>{busy ? 'Please wait…' : screen === 'login' ? 'Sign in' : screen === 'signup' ? 'Create account' : screen === 'verify-otp' ? 'Verify email' : screen === 'forgot-password' ? 'Send reset code' : 'Reset password'}</Button>
        {screen === 'verify-otp' && <Button disabled={busy} onPress={() => void resend()}>Resend code</Button>}
        <View style={{ borderTopWidth: 1, borderColor: colors.border, paddingTop: 12, gap: 8 }}>
          <View style={[s.row, { gap: 4, flexWrap: 'wrap' }]}><Txt muted>{screen === 'login' ? 'New to Planforio?' : 'Already have an account?'}</Txt>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => navigate(screen === 'login' ? 'signup' : 'login')}><Txt bold>{screen === 'login' ? 'Create an account' : 'Back to sign in'}</Txt></Pressable></View>
        </View>
      </Panel>
    </ScrollView>
  </KeyboardAvoidingView>;
}
