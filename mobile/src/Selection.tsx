import { useRef, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Check, Trash2 } from 'lucide-react-native';
import { api, ApiError } from './api';
import { Button, ErrorMessage, Sheet, Txt, s, useTheme } from './ui';

export type SelectionItem = { id: string; name: string; endpoint: string };

export function useSelection(onDeleted: (ids: string[]) => Promise<void>, warning = '',
  optimisticDelete?: (items: SelectionItem[]) => { commit: (deleted: string[]) => void }) {
  const { colors } = useTheme();
  const [items, setItems] = useState<SelectionItem[]>([]);
  const [confirmation, setConfirmation] = useState<SelectionItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  function toggle(item: SelectionItem) {
    if (pending.current) return;
    setItems(previous => previous.some(row => row.id === item.id) ? previous.filter(row => row.id !== item.id) : [...previous, item]);
  }
  async function remove() {
    if (pending.current || !confirmation) return;
    pending.current = true; setBusy(true); setError('');
    const rows = confirmation;
    const edit = optimisticDelete?.(rows);
    if (edit) setConfirmation(null);
    const deleted: string[] = [];
    const failed: SelectionItem[] = [];
    const failures: string[] = [];
    for (const item of rows) {
      try { await api(item.endpoint, 'DELETE'); deleted.push(item.id); }
      catch (error) {
        if (error instanceof ApiError && error.status === 404) deleted.push(item.id);
        else { failed.push(item); failures.push(`${item.name}: ${(error as Error).message}`); }
      }
    }
    edit?.commit(deleted);
    setItems(previous => previous.filter(item => !deleted.includes(item.id)));
    setConfirmation(failed.length ? failed : null);
    try { if (deleted.length) await onDeleted(deleted); }
    catch (error) { failures.push((error as Error).message); }
    setError(failures.join('\n'));
    pending.current = false; setBusy(false);
  }
  return {
    items, busy, toggle,
    clear: () => { if (!pending.current) setItems([]); },
    requestDelete: (rows = items) => { if (!pending.current && rows.length) { setError(''); setConfirmation(rows); } },
    bar: items.length > 0 && <View style={[s.between, { padding: 12, borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.card }]}>
      <Txt accessibilityLiveRegion="polite">{items.length} selected</Txt>
      <View style={s.row}><Button disabled={busy} onPress={() => setItems([])}>Cancel</Button><Button icon={Trash2} destructive disabled={busy} onPress={() => { setError(''); setConfirmation(items); }}>Delete</Button></View>
    </View>,
    dialog: <>
      {!confirmation && !!error && <Sheet title="Could not refresh" onClose={() => setError('')}
        footer={<Button onPress={() => setError('')}>Done</Button>}><ErrorMessage message={error} /></Sheet>}
      {confirmation && <Sheet title={`Delete ${confirmation.length === 1 ? 'item' : confirmation.length + ' items'}?`} onClose={() => { if (!pending.current) setConfirmation(null); }}
        footer={<><Button disabled={busy} onPress={() => setConfirmation(null)}>Cancel</Button><Button destructive disabled={busy} onPress={() => void remove()}>{busy ? 'Deleting…' : 'Delete'}</Button></>}>
        <Txt>{confirmation.map(item => item.name).join(', ')} will be permanently deleted.{warning ? ' ' + warning : ''}</Txt>
        <ErrorMessage message={error} />
      </Sheet>}
    </>,
  };
}

export function SelectableRow({ item, selection, onEdit, children, actions, trailingAction, accessibilityHint, disabled = false }: {
  item: SelectionItem; selection: ReturnType<typeof useSelection>; onEdit: () => void; children: ReactNode; actions?: ReactNode; trailingAction?: ReactNode; accessibilityHint?: string; disabled?: boolean;
}) {
  const { colors } = useTheme();
  const selecting = selection.items.length > 0;
  const checked = selection.items.some(row => row.id === item.id);
  return <View style={{ backgroundColor: checked ? colors.muted : 'transparent' }}><View style={{ flexDirection: 'row', alignItems: 'flex-start' }}><Pressable disabled={disabled || selection.busy} accessibilityRole={selecting ? 'checkbox' : 'button'} accessibilityLabel={item.name}
    accessibilityHint={selecting ? 'Tap to change selection' : accessibilityHint ?? 'Tap to edit. Long press to select.'}
    accessibilityState={{ checked: selecting ? checked : undefined, selected: checked }}
    aria-checked={selecting ? checked : undefined} aria-selected={checked}
    accessibilityActions={[{ name: 'select', label: 'Select' }, { name: 'edit', label: 'Edit' }]}
    onAccessibilityAction={({ nativeEvent }) => nativeEvent.actionName === 'select' ? selection.toggle(item) : onEdit()}
    onPress={() => selecting ? selection.toggle(item) : onEdit()} onLongPress={() => selection.toggle(item)}
    style={{ flex: 1, flexDirection: 'row' }}>
    {selecting && <View style={{ paddingLeft: 12, paddingTop: 16 }}><View style={{ width: 18, height: 18, borderWidth: 1, borderColor: checked ? colors.accent : colors.border, borderRadius: 4 }}>{checked && <Check size={16} color={colors.accent} />}</View></View>}
    <View style={s.flex}>{children}</View>
  </Pressable>{!selecting && trailingAction && <View style={{ paddingTop: 12, paddingRight: 12 }}>{trailingAction}</View>}</View>
    {!selecting && actions && <View style={{ paddingHorizontal: 12, paddingBottom: 12 }}>{actions}</View>}
  </View>;
}
