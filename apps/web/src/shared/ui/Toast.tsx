import { useEffect, useState } from 'react';
import { create } from 'zustand';

interface ToastState {
  message: string | null;
  key: number;
  show: (message: string) => void;
}

export const useToast = create<ToastState>((set) => ({
  message: null,
  key: 0,
  show: (message) => set((s) => ({ message, key: s.key + 1 })),
}));

export const toast = (message: string) => useToast.getState().show(message);

export function ToastHost() {
  const { message, key } = useToast();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!message) return;
    setVisible(true);
    const id = setTimeout(() => setVisible(false), 2600);
    return () => clearTimeout(id);
  }, [message, key]);
  if (!visible || !message) return null;
  return (
    <div className="toast" key={key}>
      {message}
    </div>
  );
}
