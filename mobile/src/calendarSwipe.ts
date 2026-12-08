import { PanResponder } from 'react-native';

export function calendarSwipe(previous: string | null, next: string | null, changeMonth: (month: string) => void) {
  return PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > 20 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
    onPanResponderRelease: (_, gesture) => {
      if (Math.abs(gesture.dx) < 60 || Math.abs(gesture.dx) <= Math.abs(gesture.dy) * 1.5) return;
      const month = gesture.dx < 0 ? next : previous;
      if (month) changeMonth(month);
    },
  }).panHandlers;
}
