'use client';
import { ReactNode, useEffect, useRef } from 'react';

/** Native modal dialog (focus trap, Esc to close) in the app's Material style. */
export default function Dialog({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className={`dlg card ${wide ? 'wide' : ''}`} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      {open && <><h2 className="dlg-h">{title}</h2>{children}</>}
    </dialog>
  );
}
