import { useEffect, useRef, type ReactNode } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { IconButton, Pattern, Txt, s, useTheme } from './ui';

export default function EditorPage({ title, children, onClose, footer, headerAction }: {
  title: string; children: ReactNode; onClose: () => void; footer?: ReactNode; headerAction?: ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const body = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const focusedField = useRef<ReturnType<typeof TextInput.State.currentlyFocusedInput>>(undefined);
  const viewport = useRef({ height: 0, offset: 0 });
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; });
    return () => back.remove();
  }, [onClose]);
  function revealFocusedField() {
    const focused = focusedField.current;
    const scroll = body.current;
    const content = scroll?.getInnerViewRef();
    if (!focused || !scroll || !content || TextInput.State.currentlyFocusedInput() !== focused) return;
    focused.measureLayout(content, (_x, y, _width, height) => {
      if (body.current !== scroll || TextInput.State.currentlyFocusedInput() !== focused) return;
      const { height: visible, offset } = viewport.current;
      if (!visible) return;
      const top = Math.max(0, y - 8), bottom = y + height + 8;
      if (top < offset) scroll.scrollTo({ y: top, animated: false });
      else if (bottom > offset + visible) scroll.scrollTo({ y: Math.min(top, bottom - visible), animated: false });
    });
  }
  // The app's SafeAreaView places this screen below the status bar.
  return <KeyboardAvoidingView keyboardVerticalOffset={insets.top} behavior={Platform.OS === 'web' ? undefined : 'padding'} style={[s.flex, { backgroundColor: colors.background }]}>
    <Pattern />
    <View style={[s.row, { minHeight: 56, paddingHorizontal: 12, borderBottomWidth: 1, borderColor: colors.border, backgroundColor: colors.card }]}>
      <IconButton icon={ArrowLeft} label="Back" onPress={onClose} /><Txt accessibilityRole="header" size={20} bold style={[s.flex, s.title]}>{title}</Txt>{headerAction}
    </View>
    <ScrollView ref={body} style={s.flex} keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'none'}
      contentContainerStyle={{ padding: 20, gap: 16, width: '100%', maxWidth: 720, alignSelf: 'center' }}
      onFocus={() => { if (Platform.OS !== 'web') { focusedField.current = TextInput.State.currentlyFocusedInput(); revealFocusedField(); } }}
      onLayout={({ nativeEvent }) => { viewport.current.height = nativeEvent.layout.height; revealFocusedField(); }}
      onScroll={({ nativeEvent }) => { viewport.current.offset = nativeEvent.contentOffset.y; }} scrollEventThrottle={16}>
      {children}
    </ScrollView>
    {footer && <View style={{ borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}><View style={[s.footer, { width: '100%', maxWidth: 720, alignSelf: 'center' }]}>{footer}</View></View>}
  </KeyboardAvoidingView>;
}
