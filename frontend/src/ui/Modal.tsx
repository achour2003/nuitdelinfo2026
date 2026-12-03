import { useId, useRef, type ReactNode } from 'react';
import { useFocusTrap } from './useFocusTrap';

/** Accessible modal: focus trapped inside, Escape closes, focus restored on close. */
export function Modal({
  title,
  onClose,
  children,
  wide = false,
  accent,
  kicker,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  accent?: string;
  kicker?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useFocusTrap(ref, onClose);

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        className={`modal ${wide ? 'modal--wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={accent ? ({ '--modal-accent': accent } as React.CSSProperties) : undefined}
      >
        <header className="modal__header">
          <div>
            {kicker && <p className="modal__kicker">{kicker}</p>}
            <h2 id={titleId}>{title}</h2>
          </div>
          <button type="button" className="modal__close" onClick={onClose} aria-label="Fermer">
            ×
          </button>
        </header>
        <div className="modal__body">{children}</div>
      </div>
    </div>
  );
}
