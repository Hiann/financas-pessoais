import { useEffect, useRef, type ReactNode } from 'react';
import { IconX } from './Icons';
import { LiquidGlass } from './LiquidGlass';
import { useScrollLock } from '../hooks/useScrollLock';

interface Props {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}

/** Janela modal usando o elemento <dialog> nativo (foco e tecla Esc já funcionam). */
export function Modal({ open, title, onClose, children, wide = false }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useScrollLock(open);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={`modal ${wide ? 'modal--wide' : ''}`}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <LiquidGlass blur={14} />
      <div className="modal__box">
        <header className="modal__header">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Fechar">
            <IconX />
          </button>
        </header>
        {open && children}
      </div>
    </dialog>
  );
}
