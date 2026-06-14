import { useState, useCallback, useRef } from 'react';

type ToastVariant = 'default' | 'success' | 'error' | 'info';

interface ToastState {
  message: string | null;
  variant: ToastVariant;
}

export function useToast(duration = 2200) {
  const [toast, setToast] = useState<ToastState>({ message: null, variant: 'default' });
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((message: string, variant: ToastVariant = 'default') => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setToast({ message, variant });
    timerRef.current = setTimeout(() => setToast({ message: null, variant: 'default' }), duration);
  }, [duration]);

  const success = useCallback((msg: string) => show(msg, 'success'), [show]);
  const error   = useCallback((msg: string) => show(msg, 'error'), [show]);
  const info    = useCallback((msg: string) => show(msg, 'info'), [show]);

  return { toast, show, success, error, info };
}
