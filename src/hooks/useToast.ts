import { useCallback, useState } from 'react';
import type { ToastState } from '../app/types';

export function useToast() {
  const [toast, setToast] = useState<ToastState | null>(null);
  const showToast = useCallback((title: string, subtitle?: string, tone: ToastState['tone'] = 'info') => {
    const id = Date.now();
    setToast({ id, title, subtitle, tone });
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3000);
  }, []);
  return { toast, showToast };
}
