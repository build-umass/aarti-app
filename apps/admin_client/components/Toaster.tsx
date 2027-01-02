'use client';

import { createContext, useContext, useReducer } from 'react';
import type { ReactNode } from 'react';
import { Close, Description, Provider, Root, Title, Viewport } from '@radix-ui/react-toast';
import { X } from 'lucide-react';

const LOOKS = {
  success: {
    title: 'Success',
    toast: 'bg-background text-foreground',
    close: 'text-foreground/50 hover:text-foreground',
  },
  error: {
    title: 'Error',
    toast: 'border-destructive bg-destructive text-destructive-foreground',
    close: 'text-red-300 hover:text-red-50 focus:ring-red-400 focus:ring-offset-red-600',
  },
};

interface Toast {
  kind: keyof typeof LOOKS;
  message: string;
}

const ToastContext = createContext<(toast: Toast) => void>(() => undefined);

export const useToast = () => useContext(ToastContext);

/** Shows one message at a time: a new one, with a new id, replaces the last. */
export default function Toaster({ children }: { children: ReactNode }) {
  const [{ id, kind, message }, notify] = useReducer(
    (last: Toast & { id: number }, next: Toast) => ({ ...next, id: last.id + 1 }),
    { id: 0, kind: 'success', message: '' }
  );
  const look = LOOKS[kind];

  return (
    <ToastContext value={notify}>
      {children}
      <Provider>
        {id > 0 && (
          <Root
            key={id}
            className={`group pointer-events-auto relative flex w-full items-center justify-between space-x-4 overflow-hidden rounded-md border p-6 pr-8 shadow-lg transition-all data-[swipe=cancel]:translate-x-0 data-[swipe=end]:translate-x-[var(--radix-toast-swipe-end-x)] data-[swipe=move]:translate-x-[var(--radix-toast-swipe-move-x)] data-[swipe=move]:transition-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[swipe=end]:animate-out data-[state=closed]:fade-out-80 data-[state=closed]:slide-out-to-right-full data-[state=open]:slide-in-from-top-full data-[state=open]:sm:slide-in-from-bottom-full ${look.toast}`}
          >
            <div className="grid gap-1">
              <Title className="text-sm font-semibold">{look.title}</Title>
              <Description className="text-sm opacity-90">{message}</Description>
            </div>
            <Close
              className={`absolute right-2 top-2 rounded-md p-1 opacity-0 transition-opacity focus:opacity-100 focus:outline-none focus:ring-2 group-hover:opacity-100 ${look.close}`}
            >
              <X className="h-4 w-4" />
            </Close>
          </Root>
        )}
        <Viewport className="fixed top-0 z-[100] flex max-h-screen w-full flex-col-reverse p-4 sm:bottom-0 sm:right-0 sm:top-auto sm:flex-col md:max-w-[420px]" />
      </Provider>
    </ToastContext>
  );
}
