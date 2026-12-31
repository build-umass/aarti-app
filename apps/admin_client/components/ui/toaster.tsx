'use client';

import { useToast } from '@/hooks/use-toast';
import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from '@/components/ui/toast';

export function Toaster() {
  const current = useToast();

  return (
    <ToastProvider>
      {current && (
        <Toast
          key={current.id}
          variant={current.variant}
          open={current.open}
          onOpenChange={current.onOpenChange}
        >
          <div className="grid gap-1">
            <ToastTitle>{current.title}</ToastTitle>
            <ToastDescription>{current.description}</ToastDescription>
          </div>
          <ToastClose />
        </Toast>
      )}
      <ToastViewport />
    </ToastProvider>
  );
}
