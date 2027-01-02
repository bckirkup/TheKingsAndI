export interface SessionChromeProps {
  readonly onHelp: () => void;
  readonly onSave?: () => void;
  readonly onLeave?: () => void;
  readonly saveLabel?: string;
}

export function SessionChrome({
  onHelp,
  onSave,
  onLeave,
  saveLabel = 'Save',
}: SessionChromeProps): JSX.Element {
  return (
    <div className="session-chrome" role="toolbar" aria-label="Session">
      <button type="button" className="btn" onClick={onHelp}>
        Help
      </button>
      {onSave === undefined ? null : (
        <button type="button" className="btn" onClick={onSave}>
          {saveLabel}
        </button>
      )}
      {onLeave === undefined ? null : (
        <button type="button" className="btn" onClick={onLeave}>
          Leave
        </button>
      )}
    </div>
  );
}
