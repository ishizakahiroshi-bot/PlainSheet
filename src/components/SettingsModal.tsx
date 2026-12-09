import { ModalDialog } from "./ModalDialog";
import { t, type Locale } from "../lib/i18n";
import type { Encoding, Newline } from "../types/sheet";

type SettingsModalProps = {
  open: boolean;
  encoding: Encoding;
  newline: Newline;
  zebra: boolean;
  headerHighlight: boolean;
  csvFormulaGuard: boolean;
  omitEmptyCells: boolean;
  theme: "light" | "dark" | "system";
  locale: Locale;
  useHeaderRow?: boolean;
  onEncodingChange: (encoding: Encoding) => void;
  onNewlineChange: (newline: Newline) => void;
  onZebraChange: (enabled: boolean) => void;
  onHeaderHighlightChange: (enabled: boolean) => void;
  onCsvFormulaGuardChange: (enabled: boolean) => void;
  onOmitEmptyCellsChange: (enabled: boolean) => void;
  onThemeChange: (theme: "light" | "dark" | "system") => void;
  onLocaleChange: (locale: Locale) => void;
  onUseHeaderRowChange?: (enabled: boolean) => void;
  onClose: () => void;
};

export function SettingsModal({
  open,
  encoding,
  newline,
  zebra,
  headerHighlight,
  csvFormulaGuard,
  omitEmptyCells,
  theme,
  locale,
  useHeaderRow = true,
  onEncodingChange,
  onNewlineChange,
  onZebraChange,
  onHeaderHighlightChange,
  onCsvFormulaGuardChange,
  onOmitEmptyCellsChange,
  onThemeChange,
  onLocaleChange,
  onUseHeaderRowChange,
  onClose,
}: SettingsModalProps) {
  if (!open) {
    return null;
  }

  return (
    <ModalDialog title={t("settingsTitle")} wide onClose={onClose}>
      <div className="settingsGrid">
        <label>
          <span>{t("encoding")}</span>
          <select
            aria-label={t("encoding")}
            value={encoding}
            onChange={(event) => onEncodingChange(event.target.value as Encoding)}
          >
            <option value="utf-8">UTF-8</option>
            <option value="utf-8-bom">UTF-8 BOM</option>
            <option value="cp932">Shift_JIS</option>
            <option value="euc-jp">EUC-JP</option>
            <option value="latin-1">Latin-1</option>
          </select>
        </label>
        <label>
          <span>{t("newline")}</span>
          <select
            aria-label={t("newline")}
            value={newline}
            onChange={(event) => onNewlineChange(event.target.value as Newline)}
          >
            <option value="LF">LF</option>
            <option value="CRLF">CRLF</option>
          </select>
        </label>
        <label className="checkControl">
          <input
            aria-label={t("zebra")}
            type="checkbox"
            checked={zebra}
            onChange={(event) => onZebraChange(event.target.checked)}
          />
          <span>{t("zebra")}</span>
        </label>
        <label className="checkControl">
          <input
            aria-label={t("headerHighlight")}
            type="checkbox"
            checked={headerHighlight}
            onChange={(event) => onHeaderHighlightChange(event.target.checked)}
          />
          <span>{t("headerHighlight")}</span>
        </label>
        <label className="checkControl">
          <input
            aria-label={t("csvFormulaGuard")}
            type="checkbox"
            checked={csvFormulaGuard}
            onChange={(event) => onCsvFormulaGuardChange(event.target.checked)}
          />
          <span>{t("csvFormulaGuard")}</span>
        </label>
        <label className="checkControl">
          <input
            aria-label={t("omitEmptyCells")}
            type="checkbox"
            checked={omitEmptyCells}
            onChange={(event) => onOmitEmptyCellsChange(event.target.checked)}
          />
          <span>{t("omitEmptyCells")}</span>
        </label>
        <label>
          <span>{t("theme")}</span>
          <select
            aria-label={t("theme")}
            value={theme}
            onChange={(event) => onThemeChange(event.target.value as "light" | "dark" | "system")}
          >
            <option value="light">{t("light")}</option>
            <option value="dark">{t("dark")}</option>
            <option value="system">{t("system")}</option>
          </select>
        </label>
        <label>
          <span>{t("language")}</span>
          <select value={locale} onChange={(event) => onLocaleChange(event.target.value as Locale)}>
            <option value="ja" lang="ja">日本語</option>
            <option value="en" lang="en">English</option>
          </select>
        </label>
        {onUseHeaderRowChange ? (
          <label className="checkControl">
            <input
              aria-label={t("useHeaderRow")}
              type="checkbox"
              checked={useHeaderRow}
              onChange={(event) => onUseHeaderRowChange(event.target.checked)}
            />
            <span>{t("useHeaderRow")}</span>
          </label>
        ) : null}
      </div>
      <div className="modal__actions">
        <button type="button" aria-label={t("close")} onClick={onClose}>
          {t("close")}
        </button>
      </div>
    </ModalDialog>
  );
}
