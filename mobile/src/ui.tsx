import React, { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import * as SecureStore from 'expo-secure-store';
import {
  Animated, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet,
  Text, TextInput, View, useWindowDimensions, type TextInputProps, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronDown, Moon, Sun, X, type LucideIcon } from 'lucide-react-native';

// Values mirror app/globals.css; spacing and radii mirror the existing components.
const palettes = {
  light: { background: 'hsl(240,10%,97.5%)', foreground: 'hsl(240,10%,4%)', card: '#ffffff',
    primary: 'hsl(240,6%,10%)', onPrimary: 'hsl(0,0%,98%)', muted: 'hsl(240,5%,96%)',
    secondary: 'hsl(240,4%,45%)', border: 'hsl(240,6%,90%)', accent: 'hsl(292,69%,49%)',
    destructive: 'hsl(0,72%,42%)', success: 'hsl(142,71%,45%)', warning: 'hsl(38,92%,50%)' },
  dark: { background: 'hsl(240,10%,3.9%)', foreground: 'hsl(0,0%,98%)', card: 'hsl(240,10%,6.5%)',
    primary: 'hsl(0,0%,98%)', onPrimary: 'hsl(240,6%,10%)', muted: 'hsl(240,4%,14%)',
    secondary: 'hsl(240,5%,65%)', border: 'hsl(240,4%,16%)', accent: 'hsl(292,84%,73%)',
    destructive: 'hsl(0,84%,68%)', success: 'hsl(142,70%,50%)', warning: 'hsl(38,92%,50%)' },
};
const Theme = createContext({ colors: palettes.dark, dark: true, toggle: () => {} });
export const useTheme = () => useContext(Theme);
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(true);
  useEffect(() => {
    async function restore() {
      try {
        const preference = Platform.OS === 'web' ? localStorage.getItem('planforio-theme') : await SecureStore.getItemAsync('planforio-theme');
        if (preference) setDark(preference !== 'light');
      } catch { /* Use the web app's default dark theme if storage is unavailable. */ }
    }
    void restore();
  }, []);
  function toggle() {
    const next = !dark;
    setDark(next);
    const preference = next ? 'dark' : 'light';
    try {
      if (Platform.OS === 'web') localStorage.setItem('planforio-theme', preference);
      else void SecureStore.setItemAsync('planforio-theme', preference).catch(() => {});
    } catch { /* The theme still changes if the preference cannot be persisted. */ }
  }
  return <Theme.Provider value={{ colors: dark ? palettes.dark : palettes.light, dark, toggle }}>{children}</Theme.Provider>;
}

export function Txt({ children, muted = false, mono = false, size = 14, bold = false, medium = false, style, ...props }: React.ComponentProps<typeof Text> & {
  muted?: boolean; mono?: boolean; size?: number; bold?: boolean; medium?: boolean;
}) {
  const { colors } = useTheme();
  return <Text {...props} style={[{ color: muted ? colors.secondary : colors.foreground,
    fontFamily: mono ? 'JetBrainsMono' : bold ? 'InterSemiBold' : medium ? 'InterMedium' : 'Inter', fontSize: size,
    lineHeight: size * 1.45, letterSpacing: -0.15 }, style]}>{children}</Text>;
}

export function IconButton({ icon: Icon, label, onPress, disabled, color, compact = false }: {
  icon: LucideIcon; label: string; onPress: () => void; disabled?: boolean; color?: string; compact?: boolean;
}) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={event => { event.stopPropagation(); onPress(); }}
    hitSlop={compact ? 4 : 0} style={({ pressed }) => [s.iconButton, { minWidth: compact ? 32 : 36, opacity: disabled ? 0.4 : pressed ? 0.6 : 1 }]}>
    <Icon size={17} color={color ?? colors.secondary} strokeWidth={1.7} />
  </Pressable>;
}

export function Button({ children, onPress, primary = false, disabled = false, icon: Icon, destructive = false }: {
  children: ReactNode; onPress: () => void; primary?: boolean; disabled?: boolean; icon?: LucideIcon; destructive?: boolean;
}) {
  const { colors } = useTheme();
  const color = destructive ? colors.destructive : primary ? colors.background : colors.foreground;
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={event => { event.stopPropagation(); onPress(); }}
    style={({ pressed }) => [s.button, { backgroundColor: primary ? colors.accent : colors.card,
      minHeight: primary ? 40 : 36, borderColor: primary ? colors.accent : colors.border, opacity: disabled ? 0.45 : pressed ? 0.7 : 1 }]}>
    {Icon && <Icon size={16} color={color} />}<Txt medium style={{ color }}>{children}</Txt>
  </Pressable>;
}

export function Brand({ iconOnly = false }: { iconOnly?: boolean }) {
  return <View style={s.row}>
    <Image source={require('../assets/brand.png')} style={s.brandIcon} accessible={iconOnly} accessibilityLabel={iconOnly ? 'Planforio' : undefined} />
    {!iconOnly && <Txt bold size={16}>Planforio</Txt>}
  </View>;
}
export function ThemeToggle() {
  const { dark, toggle } = useTheme();
  return <IconButton icon={dark ? Sun : Moon} label={dark ? 'Switch to light theme' : 'Switch to dark theme'} onPress={toggle} />;
}
export function Panel({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const { colors } = useTheme();
  return <View style={[s.panel, { backgroundColor: colors.card, borderColor: colors.border }, style]}>{children}</View>;
}
export function Field({ label, trailing, icon: Icon, hideLabel = false, ...props }: TextInputProps & { label: string; trailing?: ReactNode; icon?: LucideIcon; hideLabel?: boolean }) {
  const { colors } = useTheme();
  return <View style={{ gap: 6 }}>{!hideLabel && <View style={s.between}><Txt medium>{label}</Txt>{trailing}</View>}<View><TextInput {...props} accessibilityLabel={label}
    placeholderTextColor={colors.secondary} selectionColor={colors.accent}
    style={[s.input, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.background,
      minHeight: props.multiline ? 88 : 40, paddingLeft: Icon ? 36 : 12, textAlignVertical: props.multiline ? 'top' : 'center' }, props.style]} />
      {Icon && <View pointerEvents="none" style={{ position: 'absolute', left: 12, top: 12 }}><Icon size={14} color={colors.secondary} /></View>}</View></View>;
}
export function ErrorMessage({ message, retry }: { message: string; retry?: () => void }) {
  const { colors } = useTheme();
  if (!message) return null;
  return <Panel style={{ padding: 12, gap: 8 }}><Txt accessibilityRole="alert" style={{ color: colors.destructive }}>{message}</Txt>
    {retry && <Button onPress={retry}>Try again</Button>}</Panel>;
}
export function Empty({ title, description, action, onPress }: { title: string; description: string; action?: string; onPress?: () => void }) {
  return <Panel style={{ padding: 16, gap: 8, borderStyle: 'dashed' }}><Txt bold>{title}</Txt><Txt muted>{description}</Txt>
    {action && onPress && <View style={{ alignSelf: 'flex-start', marginTop: 4 }}><Button onPress={onPress}>{action}</Button></View>}</Panel>;
}
export function Skeleton() {
  const { colors } = useTheme();
  return <Panel style={{ padding: 16, gap: 14 }}><View accessibilityLabel="Loading workspace" accessibilityRole="progressbar">
    {[70, 95, 55].map((width, i) => <View key={i} style={{ height: 12, width: `${width}%`, backgroundColor: colors.muted, borderRadius: 4, marginBottom: 14 }} />)}
  </View></Panel>;
}
export function Pattern() {
  const { width, height } = useWindowDimensions();
  const { colors } = useTheme();
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} accessibilityElementsHidden>
    {Array.from({ length: Math.ceil(height / 20) }, (_, y) => <View key={y} style={{ position: 'absolute', top: y * 20, flexDirection: 'row' }}>
      {Array.from({ length: Math.ceil(width / 20) }, (_, x) => <View key={x} style={{ width: 2, height: 2, borderRadius: 1, marginRight: 18, backgroundColor: colors.foreground, opacity: 0.045 }} />)}
    </View>)}
  </View>;
}

export function Sheet({ title, children, onClose, footer, headerAction, drawer = false, fixedHeight = false }: {
  title: string; children: ReactNode; onClose: () => void; footer?: ReactNode; headerAction?: ReactNode; drawer?: boolean; fixedHeight?: boolean;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const body = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const focusedField = useRef<ReturnType<typeof TextInput.State.currentlyFocusedInput>>(undefined);
  const viewport = useRef({ height: 0, offset: 0 });

  function revealFocusedField() {
    const focused = focusedField.current;
    const scroll = body.current;
    const content = scroll?.getInnerViewRef();
    if (!focused || !scroll || !content || TextInput.State.currentlyFocusedInput() !== focused) return;

    focused.measureLayout(content, (_x, y, _width, height) => {
      if (body.current !== scroll || TextInput.State.currentlyFocusedInput() !== focused) return;
      const { height: visibleHeight, offset } = viewport.current;
      if (visibleHeight === 0) return;

      const top = Math.max(0, y - 8);
      const bottom = y + height + 8;
      if (top < offset) scroll.scrollTo({ y: top, animated: false });
      else if (bottom > offset + visibleHeight) scroll.scrollTo({ y: Math.min(top, bottom - visibleHeight), animated: false });
    });
  }

  const drawerWidth = Math.min(320, width - 32);
  const drawerX = useRef(new Animated.Value(0)).current;
  const draggingDrawer = useRef(false);
  const drawerOffset = useRef(0);
  const drawerSnapStyle = Platform.OS === 'web' ? { scrollSnapAlign: 'start', scrollSnapStop: 'always' } : {};
  const drawerPagerStyle = { ...s.flex, ...(Platform.OS === 'web' ? { scrollSnapType: 'x mandatory' } : {}) };
  const drawerStyle = { ...drawerSnapStyle, width: drawerWidth, paddingTop: insets.top, paddingBottom: insets.bottom, backgroundColor: colors.card, borderRightWidth: 1, borderColor: colors.border };

  if (drawer) return <Modal transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
    <View style={s.flex}>
      <Animated.View testID="sidebar-backdrop" pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)', opacity: drawerX.interpolate({ inputRange: [0, drawerWidth], outputRange: [1, 0], extrapolate: 'clamp' }) }]} />
      <Animated.ScrollView horizontal snapToOffsets={[0, drawerWidth]} disableIntervalMomentum decelerationRate="fast" bounces={false} overScrollMode="never" directionalLockEnabled showsHorizontalScrollIndicator={false}
        style={drawerPagerStyle} contentContainerStyle={{ alignItems: 'stretch' }} scrollEventThrottle={16}
        onTouchStart={() => { draggingDrawer.current = true; }}
        onTouchEnd={() => { draggingDrawer.current = false; if (drawerOffset.current >= drawerWidth - 1) onClose(); }}
        onTouchCancel={() => { draggingDrawer.current = false; }}
        onScrollBeginDrag={() => { draggingDrawer.current = true; }}
        onScrollEndDrag={() => { draggingDrawer.current = false; }}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: drawerX } } }], { useNativeDriver: Platform.OS !== 'web', listener: (event: { nativeEvent: { contentOffset: { x: number } } }) => {
          drawerOffset.current = event.nativeEvent.contentOffset.x;
          if (!draggingDrawer.current && drawerOffset.current >= drawerWidth - 1) onClose();
        } })}
        onMomentumScrollEnd={({ nativeEvent }) => { if (nativeEvent.contentOffset.x >= drawerWidth - 1) onClose(); }}>
        <View testID="sidebar-drawer" accessibilityViewIsModal style={drawerStyle}>{children}</View>
        <Pressable testID="sidebar-dismiss" accessibilityLabel="Close navigation" onPress={onClose} style={{ width, ...drawerSnapStyle }} />
      </Animated.ScrollView>
    </View>
  </Modal>;
  return <Modal transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
    <KeyboardAvoidingView behavior={Platform.OS === 'web' ? undefined : 'padding'} style={s.flex}>
      <Pressable accessibilityLabel="Close dialog" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)' }]} />
      <View pointerEvents="box-none" style={[s.flex, { justifyContent: width >= 640 ? 'center' : 'flex-end' }]}>
        <View accessibilityViewIsModal style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1,
          width: width >= 640 ? 520 : '100%', alignSelf: 'center', flexShrink: 1,
          height: fixedHeight ? '94%' : undefined, maxHeight: '94%', paddingBottom: insets.bottom,
          borderTopLeftRadius: 6, borderTopRightRadius: 6 }}>
          <View style={[s.sheetHeading, { borderColor: colors.border }]}><Txt size={20} bold style={s.flex}>{title}</Txt><View style={[s.row, { gap: 4 }]}>{headerAction}<IconButton icon={X} label="Close dialog" onPress={onClose} /></View></View>
          <ScrollView ref={body} keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'none'}
            contentContainerStyle={{ padding: 20, gap: 16 }} style={fixedHeight ? s.flex : { flexShrink: 1 }}
            onFocus={() => {
              if (Platform.OS === 'web') return;
              focusedField.current = TextInput.State.currentlyFocusedInput();
              revealFocusedField();
            }} onLayout={({ nativeEvent }) => {
              viewport.current.height = nativeEvent.layout.height;
              revealFocusedField();
            }} onScroll={({ nativeEvent }) => { viewport.current.offset = nativeEvent.contentOffset.y; }} scrollEventThrottle={16}>
            {children}
          </ScrollView>
          {footer && <View style={[s.footer, { borderColor: colors.border }]}>{footer}</View>}
        </View>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

export function Select({ label, value, options, onChange, hideLabel = false, style }: {
  label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void; hideLabel?: boolean; style?: ViewStyle;
}) {
  const [open, setOpen] = useState(false);
  const { colors } = useTheme();
  return <View style={{ gap: 6 }}>{!hideLabel && <Txt medium>{label}</Txt>}<Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => setOpen(true)} style={[s.button, { borderColor: colors.border, backgroundColor: colors.card, justifyContent: 'space-between' }, style]}>
    <Txt numberOfLines={1} style={{ flexShrink: 1 }}>{options.find(o => o.value === value)?.label ?? value}</Txt><ChevronDown size={12} color={colors.secondary} /></Pressable>
    {open && <Sheet title={label} onClose={() => setOpen(false)}>{options.map(option => <Pressable key={option.value} accessibilityRole="radio" accessibilityState={{ checked: option.value === value }}
      onPress={() => { onChange(option.value); setOpen(false); }} style={{ paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.border }}>
      <Txt style={option.value === value ? { color: colors.accent } : undefined}>{option.label}</Txt></Pressable>)}</Sheet>}
  </View>;
}
export const options = (...values: string[]) => values.map(value => ({ value, label: value.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase()) }));
export const s = StyleSheet.create({
  flex: { flex: 1 }, row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
  stack: { gap: 12 }, title: { fontSize: 20, lineHeight: 28, letterSpacing: -0.5 },
  panel: { borderWidth: 1, borderRadius: 6, overflow: 'hidden' },
  brandIcon: { height: 32, width: 32 },
  iconButton: { minWidth: 36, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  button: { minHeight: 36, borderWidth: 1, borderRadius: 4, paddingHorizontal: 12, paddingVertical: 6,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  input: { borderWidth: 1, borderRadius: 4, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14, fontFamily: 'Inter' },
  sheetHeading: { flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, paddingLeft: 20, paddingRight: 8, paddingVertical: 6 },
  footer: { borderTopWidth: 1, padding: 16, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 },
});
