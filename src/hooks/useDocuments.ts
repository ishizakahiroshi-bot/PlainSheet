import { useCallback, useRef, useState } from "react";
import type {
  CellValue,
  ColumnWidthMap,
  HistoryEntry,
  Range,
  Selection,
  SheetMeta,
} from "../types/sheet";
import { DEFAULT_META, EMPTY_SELECTION } from "../types/sheet";
import { calculateColumnWidths } from "../lib/columnWidth";
import { cloneRows } from "./useSheet";

export type DocumentSnapshot = {
  id: string;
  revision: symbol;
  rows: CellValue[][];
  meta: SheetMeta;
  colWidths: ColumnWidthMap;
  selection: Selection;
  range: Range;
  history: { undo: HistoryEntry[]; redo: HistoryEntry[] };
};

export type ActiveDocumentLive = {
  revision: symbol;
  rows: CellValue[][];
  meta: SheetMeta;
  colWidths: ColumnWidthMap;
  selection: Selection;
  range: Range;
  history: { undo: HistoryEntry[]; redo: HistoryEntry[] };
};

function createId(): string {
  return `doc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function cloneHistory(entries: HistoryEntry[]): HistoryEntry[] {
  return entries.map((entry) => ({
    rows: cloneRows(entry.rows),
    selection: { ...entry.selection },
  }));
}

export function createDocument(
  rows: CellValue[][] = [[""]],
  meta: Partial<SheetMeta> = {},
): DocumentSnapshot {
  const cloned = cloneRows(rows);
  return {
    id: createId(),
    revision: Symbol(),
    rows: cloned,
    meta: { ...DEFAULT_META, ...meta, dirty: meta.dirty ?? false },
    colWidths: calculateColumnWidths(cloned),
    selection: { ...EMPTY_SELECTION },
    range: null,
    history: { undo: [], redo: [] },
  };
}

function captureDocument(doc: DocumentSnapshot, live: ActiveDocumentLive): DocumentSnapshot {
  return {
    ...doc,
    revision: live.revision,
    rows: cloneRows(live.rows),
    meta: { ...live.meta },
    colWidths: { ...live.colWidths },
    selection: { ...live.selection },
    range: live.range ? { ...live.range } : null,
    history: {
      undo: cloneHistory(live.history.undo),
      redo: cloneHistory(live.history.redo),
    },
  };
}

/**
 * Multi-document tab state. Inactive docs are fully serialized; the active
 * document is mirrored into useSheet/useSelection/useHistory by App.
 */
export function useDocuments(initial?: DocumentSnapshot) {
  const [documents, setDocuments] = useState<DocumentSnapshot[]>(
    () => [initial ?? createDocument([[""]], { dirty: false })],
  );
  const [activeId, setActiveId] = useState(documents[0]!.id);
  const documentsRef = useRef(documents);
  const activeIdRef = useRef(activeId);

  const active = documents.find((doc) => doc.id === activeId) ?? documents[0]!;
  const anyDirty = documents.some((doc) => doc.meta.dirty);

  const publish = useCallback((next: DocumentSnapshot[], id: string) => {
    documentsRef.current = next;
    activeIdRef.current = id;
    setDocuments(next);
    setActiveId(id);
  }, []);

  const snapshot = useCallback((live?: ActiveDocumentLive) => {
    if (!live) {
      return documentsRef.current;
    }
    return documentsRef.current.map((doc) =>
      doc.id === activeIdRef.current ? captureDocument(doc, live) : doc,
    );
  }, []);

  const openDocument = useCallback(
    (
      rows: CellValue[][],
      meta: Partial<SheetMeta>,
      live?: ActiveDocumentLive,
      replaceStarter = false,
    ): DocumentSnapshot => {
      const current = snapshot(live);
      if (meta.filePath) {
        const match = current.find(
          (doc) => doc.meta.filePath && doc.meta.filePath === meta.filePath,
        );
        if (match) {
          publish(current, match.id);
          return match;
        }
      }
      const doc = createDocument(rows, meta);
      publish(replaceStarter ? [doc] : [...current, doc], doc.id);
      return doc;
    },
    [publish, snapshot],
  );

  const addBlankDocument = useCallback(
    (live?: ActiveDocumentLive): DocumentSnapshot => {
      return openDocument([[""]], { dirty: false }, live);
    },
    [openDocument],
  );

  const switchTo = useCallback(
    (id: string, live?: ActiveDocumentLive): DocumentSnapshot | null => {
      if (id === activeIdRef.current) {
        return null;
      }
      const source = snapshot(live);
      const target = source.find((doc) => doc.id === id);
      if (!target) {
        return null;
      }
      publish(source, id);
      return target;
    },
    [publish, snapshot],
  );

  const closeDocument = useCallback(
    (id: string, live?: ActiveDocumentLive): { closed: boolean; next: DocumentSnapshot | null } => {
      const wasActive = id === activeIdRef.current;
      const source = snapshot(wasActive ? undefined : live);
      if (source.length <= 1) {
        return { closed: false, next: null };
      }
      const remaining = source.filter((doc) => doc.id !== id);
      if (remaining.length === source.length) {
        return { closed: false, next: null };
      }
      let nextActiveId = activeIdRef.current;
      if (nextActiveId === id) {
        const closedIndex = source.findIndex((doc) => doc.id === id);
        nextActiveId = remaining[Math.min(closedIndex, remaining.length - 1)]!.id;
      }
      publish(remaining, nextActiveId);
      return {
        closed: true,
        next: wasActive ? remaining.find((doc) => doc.id === nextActiveId)! : null,
      };
    },
    [publish, snapshot],
  );

  const updateSavedDocument = useCallback(
    (id: string, update: (doc: DocumentSnapshot) => SheetMeta, live?: ActiveDocumentLive) => {
      const current = snapshot(live);
      const target = current.find((doc) => doc.id === id);
      if (!target) {
        return null;
      }
      const meta = update(target);
      publish(current.map((doc) => doc.id === id ? { ...doc, meta } : doc), activeIdRef.current);
      return meta;
    },
    [publish, snapshot],
  );

  return {
    documents,
    activeId: active.id,
    active,
    anyDirty,
    openDocument,
    addBlankDocument,
    switchTo,
    closeDocument,
    getActiveId: () => activeIdRef.current,
    updateSavedDocument,
  };
}
