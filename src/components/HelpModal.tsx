import { ModalDialog } from "./ModalDialog";
import { t } from "../lib/i18n";

type HelpModalProps = {
  open: boolean;
  onClose: () => void;
};

const shortcuts = [
  ["Ctrl+O", "shortcutOpen"],
  ["Ctrl+S", "shortcutSave"],
  ["Ctrl+F", "shortcutSearch"],
  ["Ctrl+H", "shortcutReplace"],
  ["Ctrl+A", "shortcutSelectAll"],
  ["Ctrl+C / Ctrl+X / Ctrl+V", "shortcutCopyPaste"],
  ["Arrows / Tab / Enter", "shortcutNavigate"],
  ["Type / F2 / Double-click", "shortcutEditCell"],
  ["Delete", "shortcutClearCell"],
  ["Ctrl+Z / Ctrl+Y", "shortcutUndoRedo"],
  ["Name box + Enter", "shortcutJump"],
  ["Ctrl+= / Ctrl+- / Ctrl+0", "shortcutZoom"],
] as const;

export function HelpModal({ open, onClose }: HelpModalProps) {
  if (!open) {
    return null;
  }

  return (
    <ModalDialog title={t("helpTitle")} wide onClose={onClose}>
      <table className="shortcutTable">
        <tbody>
          {shortcuts.map(([key, label]) => (
            <tr key={key}>
              <th>{key}</th>
              <td>{t(label)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="modal__actions">
        <button type="button" aria-label={t("close")} onClick={onClose}>
          {t("close")}
        </button>
      </div>
    </ModalDialog>
  );
}
