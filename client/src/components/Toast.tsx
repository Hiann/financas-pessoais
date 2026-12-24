import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { LiquidGlass } from './LiquidGlass';

type ToastKind = 'success' | 'error' | 'info';
interface ToastAction {
  label: string;
  run: () => void;
}
interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
  action?: ToastAction;
  duration: number;
}
type Show = (message: string, kind?: ToastKind, action?: ToastAction) => void;

const ToastContext = createContext<Show>(() => {});

/** Avisos no canto da tela. Com ação (ex.: "Desfazer"), o aviso fica mais tempo. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const remove = (id: number) => setItems((list) => list.filter((t) => t.id !== id));

  const show = useCallback<Show>((message, kind = 'success', action) => {
    const id = Date.now() + Math.random();
    const duration = action ? 7000 : 3500;
    setItems((list) => [...list.slice(-3), { id, kind, message, action, duration }]);
    setTimeout(() => remove(id), duration);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast toast--${t.kind}`}>
            <LiquidGlass blur={12} />
            <span className="toast__text">{t.message}</span>
            {t.action && (
              <button
                className="toast__action"
                onClick={() => {
                  t.action!.run();
                  remove(t.id);
                }}
              >
                {t.action.label}
              </button>
            )}
            {t.action && <span className="toast__timer" style={{ animationDuration: `${t.duration}ms` }} />}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
