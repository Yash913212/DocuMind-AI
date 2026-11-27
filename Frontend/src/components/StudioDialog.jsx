import { useEffect, useRef, useCallback } from "react";

// Native dialogs keep focus inside the overlay and make background controls inert.
export function StudioDialog({
  open,
  onClose,
  label = undefined,
  labelledBy,
  children,
  className = "",
}) {
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const dialog = ref.current;
    if (!dialog) return;
    const previous = document.activeElement;
    if (!dialog.open) {
      dialog.showModal();
    }
    return () => {
      if (dialog.open) {
        dialog.close();
      }
      if (previous?.isConnected) {
        previous.focus?.();
      }
    };
  }, [open]);

  const handleBackdropClick = useCallback(
    (event) => {
      if (!ref.current) return;
      // When clicking the backdrop of a native dialog, event.target is the dialog itself.
      // Verify the click coordinates were outside the dialog content box.
      if (event.target === ref.current) {
        const rect = ref.current.getBoundingClientRect();
        const clickedOutside =
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom;
        if (clickedOutside) {
          onClose?.();
        }
      }
    },
    [onClose],
  );

  if (!open) return null;

  return (
    <dialog
      ref={ref}
      className={`studio-dialog ${className}`}
      aria-label={label}
      aria-labelledby={labelledBy}
      onCancel={onClose}
      onClick={handleBackdropClick}
    >
      {children}
    </dialog>
  );
}
