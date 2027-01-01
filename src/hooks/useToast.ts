import { useCallback, useEffect, useRef, useState } from 'react';
import type { ToastState } from '../app/types';

export function useToast() {
  const [toast, setToast] = useState<ToastState | null>(null);
  const nextId = useRef(0);

  const showToast = useCallback((title: string, subtitle?: string, tone: ToastState['tone'] = 'info') => {
    const id = ++nextId.current;
    setToast({ id, title, subtitle, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = toast.id;
    const timer = setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  return { toast, showToast };
}
