import { Plus, X } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { t } from "../lib/i18n";
import type { DocumentSnapshot } from "../hooks/useDocuments";

type TabBarProps = {
  documents: DocumentSnapshot[];
  activeId: string;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  onNew: () => void;
};

export function TabBar({ documents, activeId, onSelect, onClose, onNew }: TabBarProps) {
  const tabs = useRef(new Map<string, HTMLButtonElement>());
  const closingTab = useRef<string>();

  useLayoutEffect(() => {
    if (closingTab.current && !tabs.current.has(closingTab.current)) {
      if (document.activeElement === document.body) tabs.current.get(activeId)?.focus();
      closingTab.current = undefined;
    }
  }, [activeId, documents]);

  return (
    <div className="tabBar">
      <div className="tabBar__tabs" role="tablist" aria-label={t("tabsLabel")}>
        {documents.map((doc, index) => {
          const active = doc.id === activeId;
          const label = doc.meta.fileName ?? t("untitled");
          return (
            <div key={doc.id} className={`tabBar__item${active ? " tabBar__item--active" : ""}`} role="presentation">
              <button
                type="button"
                className="tabBar__tab"
                ref={(button) => {
                  if (button) tabs.current.set(doc.id, button);
                  else tabs.current.delete(doc.id);
                }}
                role="tab"
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                onClick={() => onSelect(doc.id)}
                onKeyDown={(event) => {
                  const count = documents.length;
                  let nextIndex: number;
                  switch (event.key) {
                    case "ArrowLeft":
                      nextIndex = (index + count - 1) % count;
                      break;
                    case "ArrowRight":
                      nextIndex = (index + 1) % count;
                      break;
                    case "Home":
                      nextIndex = 0;
                      break;
                    case "End":
                      nextIndex = count - 1;
                      break;
                    default:
                      return;
                  }
                  event.preventDefault();
                  const next = documents[nextIndex]!;
                  tabs.current.get(next.id)?.focus();
                  if (next.id !== activeId) onSelect(next.id);
                }}
              >
                <span className="tabBar__label" title={doc.meta.filePath ?? label}>
                  {doc.meta.dirty ? "● " : ""}
                  {label}
                </span>
              </button>
              {documents.length > 1 ? (
                <button
                  type="button"
                  className="tabBar__close"
                  aria-label={t("closeTab")}
                  tabIndex={active ? 0 : -1}
                  onClick={() => {
                    closingTab.current = doc.id;
                    tabs.current.get(doc.id)?.focus();
                    onClose(doc.id);
                  }}
                >
                  <X size={12} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
      <button type="button" className="tabBar__add" aria-label={t("newTab")} onClick={onNew}>
        <Plus size={14} aria-hidden="true" />
      </button>
    </div>
  );
}
