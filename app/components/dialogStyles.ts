import motion from './EntranceMotion.module.css';

export const dialogOverlayClass = `fixed inset-0 bg-black/60 ${motion.overlay}`;
const sheetLayoutClass = 'fixed right-0 bottom-0 left-0 flex max-h-[calc(100dvh-1rem)] w-full flex-col overflow-hidden rounded-t-md border-t border-border bg-card';
export const dialogSheetClass = `${sheetLayoutClass} ${motion.sheet}`;
export const dialogPanelClass = [
  sheetLayoutClass,
  'md:top-1/2 md:right-auto md:bottom-auto md:left-1/2 md:max-h-[calc(100dvh-2rem)] md:w-[calc(100%-2rem)] md:max-w-md md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-md md:border',
  motion.modal,
].join(' ');
export const dialogFooterClass = 'flex shrink-0 flex-wrap justify-end gap-2 border-t border-border px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:pb-3';
