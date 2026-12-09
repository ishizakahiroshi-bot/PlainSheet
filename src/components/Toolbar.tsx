import {
  Bot,
  CircleHelp,
  Columns3,
  FilePlus2,
  FolderOpen,
  MoreHorizontal,
  Rows3,
  Redo2,
  Save,
  SaveAll,
  Search,
  Settings,
  Trash2,
  Undo2,
} from "lucide-react";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { t } from "../lib/i18n";

const compactToolbar = "(max-width: 1150px)";

function subscribeToCompactToolbar(notify: () => void) {
  const media = window.matchMedia(compactToolbar);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

function isCompactToolbar() {
  return window.matchMedia(compactToolbar).matches;
}

type ToolbarAction = {
  label: string;
  icon: typeof FilePlus2;
  action: () => void;
  disabled?: boolean;
  danger?: boolean;
};

function ActionButton({
  item: { label, icon: Icon, action, disabled, danger },
  onClick = action,
}: { item: ToolbarAction; onClick?: () => void }) {
  return (
    <button
      className={`toolbar__button${danger ? " toolbar__button--danger" : ""}`}
      type="button"
      disabled={disabled}
      onClick={onClick}
    >
      <Icon size={16} aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
type ToolbarProps = {
  canUndo: boolean;
  canRedo: boolean;
  onNew: () => void;
  onOpen: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onSearch: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onInsertRow: () => void;
  onInsertColumn: () => void;
  onDeleteRow: () => void;
  onDeleteColumn: () => void;
  onAutoFit: () => void;
  onAiCopy: () => void;
  onSettings: () => void;
  onHelp: () => void;
};

export function Toolbar({
  canUndo,
  canRedo,
  onNew,
  onOpen,
  onSave,
  onSaveAs,
  onSearch,
  onUndo,
  onRedo,
  onInsertRow,
  onInsertColumn,
  onDeleteRow,
  onDeleteColumn,
  onAutoFit,
  onAiCopy,
  onSettings,
  onHelp,
}: ToolbarProps) {
  const compact = useSyncExternalStore(subscribeToCompactToolbar, isCompactToolbar, () => false);
  const [expanded, setExpanded] = useState(false);
  const overflow = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!compact) setExpanded(false);
    if (!compact || !expanded) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !overflow.current?.contains(event.target)) setExpanded(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [compact, expanded]);

  const secondary: ToolbarAction[] = [
    { label: t("saveAs"), icon: SaveAll, action: onSaveAs },
    { label: t("undo"), icon: Undo2, action: onUndo, disabled: !canUndo },
    { label: t("redo"), icon: Redo2, action: onRedo, disabled: !canRedo },
    { label: t("insertRow"), icon: Rows3, action: onInsertRow },
    { label: t("insertColumn"), icon: Columns3, action: onInsertColumn },
    { label: t("deleteRow"), icon: Trash2, action: onDeleteRow, danger: true },
    { label: t("deleteCol"), icon: Trash2, action: onDeleteColumn, danger: true },
    { label: t("autoFit"), icon: Columns3, action: onAutoFit },
    { label: t("aiCopy"), icon: Bot, action: onAiCopy },
    ...(compact ? [{ label: t("help"), icon: CircleHelp, action: onHelp }] : []),
  ];

  const dismissAndFocus = () => {
    setExpanded(false);
    trigger.current?.focus();
  };

  return (
    <nav className="toolbar" aria-label={t("toolbarLabel")}>
      <button className="toolbar__button" type="button" aria-label={t("newSheet")} onClick={onNew}>
        <FilePlus2 size={16} aria-hidden="true" />
        <span>{t("newFile")}</span>
      </button>
      <button className="toolbar__button" type="button" aria-label={t("open")} onClick={onOpen}>
        <FolderOpen size={16} aria-hidden="true" />
        <span>{t("open")}</span>
      </button>
      <button className="toolbar__button" type="button" aria-label={t("save")} onClick={onSave}>
        <Save size={16} aria-hidden="true" />
        <span>{t("save")}</span>
      </button>
      <button className="toolbar__button" type="button" aria-label={t("search")} onClick={onSearch}>
        <Search size={16} aria-hidden="true" />
        <span>{t("search")}</span>
      </button>
      {!compact && secondary.map((item) => <ActionButton key={item.label} item={item} />)}
      <div className="toolbar__spacer" />
      <button className="toolbar__iconButton" type="button" aria-label={t("settings")} onClick={onSettings}>
        <Settings size={16} aria-hidden="true" />
      </button>
      {!compact && (
        <button className="toolbar__iconButton" type="button" aria-label={t("help")} onClick={onHelp}>
          <CircleHelp size={16} aria-hidden="true" />
        </button>
      )}
      {compact && (
        <div
          className="toolbar__overflow"
          ref={overflow}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false);
          }}
          onKeyDown={(event) => {
            if (expanded && event.key === "Escape") {
              event.stopPropagation();
              dismissAndFocus();
            }
          }}
        >
          <button
            className="toolbar__iconButton"
            type="button"
            ref={trigger}
            aria-label={t("moreActions")}
            aria-expanded={expanded}
            aria-controls={panelId}
            onClick={() => setExpanded((value) => !value)}
          >
            <MoreHorizontal size={16} aria-hidden="true" />
          </button>
          <div className="toolbar__overflowActions" id={panelId} hidden={!expanded}>
            {secondary.map((item) => (
              <ActionButton
                key={item.label}
                item={item}
                onClick={() => {
                  dismissAndFocus();
                  item.action();
                }}
              />
            ))}
          </div>
        </div>
      )}
    </nav>
  );
}
