import { ModalDialog } from "./ModalDialog";
import { t } from "../lib/i18n";

type ConfirmDialogProps = {
  open: boolean;
  title?: string;
  message?: string;
  onConfirm: () => void;
  onCancel: () => void;
  fallbackFocus?: HTMLElement | null;
};

export function ConfirmDialog({ open, title, message, onConfirm, onCancel, fallbackFocus }: ConfirmDialogProps) {
  if (!open) {
    return null;
  }

  return (
    <ModalDialog title={title ?? t("confirmDeleteTitle")} description={message ?? t("confirmDeleteMessage")} fallbackFocus={fallbackFocus} onClose={onCancel}>
      <div className="modal__actions">
        <button type="button" aria-label={t("cancel")} onClick={onCancel}>
          {t("cancel")}
        </button>
        <button className="dangerButton" type="button" aria-label={t("deleteAction")} onClick={onConfirm}>
          {t("deleteAction")}
        </button>
      </div>
    </ModalDialog>
  );
}
