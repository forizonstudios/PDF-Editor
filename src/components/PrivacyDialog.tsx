import { useEffect, useRef } from 'react';
import { ShieldCheck, WifiOff, Cpu, Lock, X } from 'lucide-react';

interface PrivacyDialogProps {
  open: boolean;
  onClose: () => void;
  filesProcessed: number;
}

export function PrivacyDialog({ open, onClose, filesProcessed }: PrivacyDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Light-dismiss fallback for browsers without native `closedby="any"`
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
    };

    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="privacy-dialog"
      aria-labelledby="privacy-dialog-title"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="dialog-header">
        <div className="dialog-title-row">
          <span className="shield-icon">
            <ShieldCheck size={20} />
          </span>
          <h1 id="privacy-dialog-title">100% Private Local Processing</h1>
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label="Close privacy details"
          onClick={() => dialogRef.current?.close()}
        >
          <X size={18} />
        </button>
      </div>

      <p className="dialog-lead">
        Unlike cloud PDF editors, your documents never leave your device. Every merge, split,
        conversion, and edit runs strictly inside your browser memory.
      </p>

      <div className="privacy-stats">
        <div className="stat-box">
          <span className="stat-value">0 B</span>
          <span className="stat-label">Uploaded to any server</span>
        </div>
        <div className="stat-box">
          <span className="stat-value">{filesProcessed}</span>
          <span className="stat-label">Processed locally this session</span>
        </div>
      </div>

      <ul className="privacy-list">
        <li>
          <Cpu size={18} />
          <div>
            <strong>In-Browser PDF Engine</strong>
            <span>Powered by pdf-lib &amp; PDF.js running directly on your CPU.</span>
          </div>
        </li>
        <li>
          <WifiOff size={18} />
          <div>
            <strong>Works Offline</strong>
            <span>Once loaded, disconnect your Wi-Fi and every tool still works.</span>
          </div>
        </li>
        <li>
          <Lock size={18} />
          <div>
            <strong>No Limits, No Watermarks, No Accounts</strong>
            <span>No file-size paywalls, no daily caps, and no tracking cookies.</span>
          </div>
        </li>
      </ul>

      <form method="dialog" className="dialog-footer">
        <button type="submit" className="btn btn-primary" autoFocus>
          Got it
        </button>
      </form>
    </dialog>
  );
}
