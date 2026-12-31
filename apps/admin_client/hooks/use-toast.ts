'use client';

import { useSyncExternalStore } from 'react';

import type { ToastProps } from '@/components/ui/toast';

type ToastMessage = {
  title: string;
  description: string;
  variant?: ToastProps['variant'];
};

type CurrentToast = ToastMessage & Required<Pick<ToastProps, 'open' | 'onOpenChange'>> & { id: number };

// Only one toast shows at a time: a new one replaces the last.
let current: CurrentToast | null = null;
let count = 0;
const listeners = new Set<() => void>();

function publish(next: CurrentToast) {
  current = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function toast(message: ToastMessage) {
  const id = ++count;
  publish({
    ...message,
    id,
    open: true,
    onOpenChange: (open) => {
      // Keep the closed toast, so that its exit animation can play.
      if (!open && current?.id === id) publish({ ...current, open: false });
    },
  });
}

export function toastSuccess(description: string) {
  toast({ title: 'Success', description });
}

export function toastError(description: string) {
  toast({ title: 'Error', description, variant: 'destructive' });
}

export function useToast() {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null
  );
}
