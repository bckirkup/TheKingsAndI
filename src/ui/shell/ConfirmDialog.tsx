import { useEffect, useRef } from 'react';

export interface ConfirmDialogProps {
  readonly title: string;
  readonly body: string;
  readonly confirmLabel: string;
  readonly cancelLabel: string;
  readonly extraLabel?: string;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
  readonly onExtra?: () => void;
}

export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  cancelLabel,
  extraLabel,
  onConfirm,
  onCancel,
  onExtra,
}: ConfirmDialogProps): JSX.Element {
  const cancelRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div className="confirm-dialog" role="presentation">
      <div
        className="confirm-dialog__card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-body"
      >
        <h2 id="confirm-title">{title}</h2>
        <p id="confirm-body">{body}</p>
        <div className="shell-screen__actions">
          <button
            type="button"
            className="btn btn--primary"
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
          {extraLabel !== undefined && onExtra !== undefined ? (
            <button type="button" className="btn" onClick={onExtra}>
              {extraLabel}
            </button>
          ) : null}
          <button
            ref={cancelRef}
            type="button"
            className="btn"
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
