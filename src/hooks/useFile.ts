import { useCallback, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  detectDelimiter,
  detectNewline,
  parseCsvStream,
  STREAM_PARSE_THRESHOLD,
} from "../lib/csv";
import {
  browserTextEncoding,
  decodeBrowserText,
  encodeBrowserText,
  streamBrowserText,
  UnsupportedBrowserEncoding,
} from "../lib/browserEncoding";
import { parseTableText, serializeTableText, type SerializeOptions } from "../lib/formats";
import { t } from "../lib/i18n";
import type { CellValue, Delimiter, FileFormat, SheetMeta } from "../types/sheet";

type FileDocument = {
  id: string;
  revision: symbol;
  rows: CellValue[][];
  meta: SheetMeta;
};

type AdoptLoadedFile = (rows: CellValue[][], meta: Partial<SheetMeta>, handle?: FsFileHandle) => void;

type UseFileOptions = {
  loadData: (rows: CellValue[][], meta: Partial<SheetMeta>) => string;
  getDocument: () => FileDocument;
  applySave: (document: FileDocument, meta: Partial<SheetMeta>) => boolean;
  onToast: (message: string) => void;
  /** Called when a filesystem path is opened/saved (Tauri recent-files list). */
  onRecentPath?: (path: string) => void;
};

type FileDropPayload =
  | {
      paths?: string[];
    }
  | string[];

export function useFile({
  loadData,
  getDocument,
  applySave,
  onToast,
  onRecentPath,
}: UseFileOptions) {
  const handles = useRef(new Map<string, FsFileHandle>());
  const saving = useRef(new Set<string>());
  const loadGenerationRef = useRef(0);
  const loadDataRef = useRef(loadData);
  const onRecentPathRef = useRef(onRecentPath);
  loadDataRef.current = loadData;
  onRecentPathRef.current = onRecentPath;

  const forgetDocument = useCallback((id: string) => {
    handles.current.delete(id);
  }, []);
  const adoptLoadedFile = useCallback((rows: CellValue[][], meta: Partial<SheetMeta>, handle?: FsFileHandle) => {
    const id = loadDataRef.current(rows, meta);
    if (handle) {
      handles.current.set(id, handle);
    }
  }, []);

  const loadPath = useCallback(
    async (path: string) => {
      const generation = ++loadGenerationRef.current;
      try {
        const { content, encoding } = await invoke<{ content: string; encoding: string }>(
          "read_file",
          { path },
        );
        if (generation !== loadGenerationRef.current) {
          return;
        }
        const format = formatFromPath(path);
        const delimiter = detectDelimiter(content);
        const newline = detectNewline(content);
        const rows = parseTableText(content, format, delimiter);
        adoptLoadedFile(rows, {
          filePath: path,
          fileName: fileNameFromPath(path),
          encoding: normalizeEncoding(encoding),
          newline,
          delimiter,
          format,
        });
        onRecentPathRef.current?.(path);
        onToast(t("toastLoaded"));
      } catch {
        if (generation !== loadGenerationRef.current) {
          return;
        }
        onToast(t("toastLoadFailed"));
      }
    },
    [adoptLoadedFile, onToast],
  );

  const openFile = useCallback(async () => {
    try {
      if (!isTauriRuntime()) {
        await openBrowserFile(adoptLoadedFile, onToast);
        return;
      }
      const path = await invoke<string | null>("open_file_dialog");
      if (path) {
        await loadPath(path);
      }
    } catch {
      onToast(t("toastLoadFailed"));
    }
  }, [adoptLoadedFile, loadPath, onToast]);

  const save = useCallback(async (chooseTarget: boolean) => {
    const source = getDocument();
    const { id, rows, meta } = source;
    if (saving.current.has(id)) {
      onToast(t("toastSaveInProgress"));
      return;
    }
    saving.current.add(id);
    const serialize = (format: FileFormat, delimiter: Delimiter) =>
      serializeTableText(rows, format, delimiter, meta.newline, serializeOptions(meta));
    const defaultName = meta.fileName ?? "untitled.csv";
    const targetOptions = (name: string) => {
      const format = formatFromPath(name);
      const delimiter = format === meta.format ? meta.delimiter : delimiterFromFormat(format);
      return { format, delimiter };
    };
    try {
      if (!isTauriRuntime()) {
        const existingHandle = !chooseTarget ? handles.current.get(id) : undefined;
        if (existingHandle && await hasWritePermission(existingHandle)) {
          const content = encodeBrowserText(serialize(meta.format ?? "csv", meta.delimiter), meta.encoding);
          await writeFileHandle(existingHandle, content);
          applySave(source, { dirty: false });
          onToast(t("toastSaved"));
          return;
        }

        const fsWindow = fsAccessWindow();
        if (fsWindow?.showSaveFilePicker) {
          let handle: FsFileHandle;
          try {
            handle = await fsWindow.showSaveFilePicker({
              suggestedName: defaultName,
              types: saveFilePickerTypes(),
            });
          } catch (error) {
            if (isPickerCancelled(error)) {
              return;
            }
            throw error;
          }
          const { format, delimiter } = targetOptions(handle.name);
          const content = encodeBrowserText(serialize(format, delimiter), meta.encoding);
          await writeFileHandle(handle, content);
          if (applySave(source, {
            fileName: handle.name,
            delimiter,
            dirty: false,
            format,
          })) {
            handles.current.set(id, handle);
          }
          onToast(t("toastSaved"));
          return;
        }
        const fileName = chooseTarget ? window.prompt(t("saveAs"), defaultName) : defaultName;
        if (!fileName) {
          return;
        }
        const { format, delimiter } = chooseTarget
          ? targetOptions(fileName)
          : { format: meta.format ?? "csv", delimiter: meta.delimiter };
        const content = encodeBrowserText(serialize(format, delimiter), meta.encoding);
        downloadText(content, fileName);
        if (applySave(source, chooseTarget ? { fileName, delimiter, dirty: false, format } : { dirty: false })) {
          handles.current.delete(id);
        }
        onToast(t("toastDownloadStarted"));
        return;
      }
      const useCurrentPath = !chooseTarget && !!meta.filePath;
      const path = useCurrentPath
        ? meta.filePath
        : await invoke<string | null>("save_file_dialog", { defaultName });
      if (!path) {
        return;
      }
      const { format, delimiter } = useCurrentPath
        ? { format: meta.format ?? "csv", delimiter: meta.delimiter }
        : targetOptions(path);
      const encoding = encodingForFormat(format, meta.encoding);
      const content = serialize(format, delimiter);
      await invoke("write_file", { path, content, encoding });
      applySave(source, useCurrentPath
        ? { encoding, dirty: false }
        : { filePath: path, fileName: fileNameFromPath(path), delimiter, encoding, dirty: false, format });
      onRecentPathRef.current?.(path);
      onToast(t("toastSaved"));
    } catch (error) {
      onToast(saveErrorMessage(error));
    } finally {
      saving.current.delete(id);
    }
  }, [getDocument, applySave, onToast]);

  const loadSample = useCallback(async () => {
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}sample.csv`);
      if (!response.ok) {
        throw new Error("sample file is unavailable");
      }
      const content = await response.text();
      const rows = parseTableText(content, "csv", ",");
      adoptLoadedFile(rows, {
        fileName: "sample.csv",
        delimiter: ",",
        newline: detectNewline(content),
        encoding: "utf-8",
        format: "csv",
      });
      onToast(t("toastLoaded"));
    } catch {
      onToast(t("toastLoadFailed"));
    }
  }, [adoptLoadedFile, onToast]);

  useEffect(() => {
    if (!isTauriRuntime()) {
      const handleDragOver = (event: DragEvent) => {
        event.preventDefault();
      };
      const handleDrop = (event: DragEvent) => {
        event.preventDefault();
        const file = event.dataTransfer?.files[0];
        if (file) {
          void loadBrowserFile(file, adoptLoadedFile, onToast);
        }
      };
      window.addEventListener("dragover", handleDragOver);
      window.addEventListener("drop", handleDrop);
      return () => {
        window.removeEventListener("dragover", handleDragOver);
        window.removeEventListener("drop", handleDrop);
      };
    }

    let unlisten: (() => void) | undefined;
    let cancelled = false;
    listen<FileDropPayload>("tauri://drag-drop", (event) => {
      const path = extractDropPath(event.payload);
      if (!path) {
        return;
      }
      void loadPath(path);
    })
      .then((handler) => {
        if (cancelled) {
          handler();
          return;
        }
        unlisten = handler;
      })
      .catch(() => {
        if (!cancelled) {
          onToast(t("toastLoadFailed"));
        }
      });

    return () => {
      cancelled = true;
      if (unlisten) {
        unlisten();
      }
    };
  }, [adoptLoadedFile, loadPath, onToast]);

  return {
    openFile,
    saveFile: () => save(false),
    saveAs: () => save(true),
    loadPath,
    loadSample,
    forgetDocument,
  };
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function fileNameFromPath(path: string): string {
  return path.split(/[\\/]/).at(-1) ?? path;
}

export function formatFromPath(path: string): FileFormat {
  const lower = path.toLowerCase();
  if (lower.endsWith(".tsv")) {
    return "tsv";
  }
  if (lower.endsWith(".md") || lower.endsWith(".markdown")) {
    return "markdown";
  }
  if (lower.endsWith(".json")) {
    return "json";
  }
  if (lower.endsWith(".yaml") || lower.endsWith(".yml")) {
    return "yaml";
  }
  return "csv";
}

export function delimiterFromFormat(format: FileFormat): Delimiter {
  return format === "tsv" ? "\t" : ",";
}

function normalizeEncoding(value: string): SheetMeta["encoding"] {
  if (value === "utf-8-bom" || value === "cp932" || value === "euc-jp" || value === "latin-1") {
    return value;
  }
  return "utf-8";
}

function extractDropPath(payload: FileDropPayload): string | null {
  if (Array.isArray(payload)) {
    return payload[0] ?? null;
  }
  return payload.paths?.[0] ?? null;
}

async function openBrowserFile(
  adoptLoadedFile: AdoptLoadedFile,
  onToast: UseFileOptions["onToast"],
): Promise<void> {
  const fsWindow = fsAccessWindow();
  if (fsWindow?.showOpenFilePicker) {
    try {
      const [handle] = await fsWindow.showOpenFilePicker({
        multiple: false,
        types: openFilePickerTypes(),
      });
      if (!handle?.getFile) {
        return;
      }
      const file = await handle.getFile();
      await loadBrowserFile(file, adoptLoadedFile, onToast, handle);
      return;
    } catch (error) {
      // User cancel → AbortError; fall through only for unexpected errors.
      if (isPickerCancelled(error)) {
        return;
      }
      // Fall back to <input type=file>.
    }
  }

  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".csv,.tsv,.txt,.md,.markdown,.json,.yaml,.yml,text/csv,text/tab-separated-values";
  const file = await new Promise<File | null>((resolve) => {
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
  if (file) {
    await loadBrowserFile(file, adoptLoadedFile, onToast);
  }
}

async function loadBrowserFile(
  file: File,
  adoptLoadedFile: AdoptLoadedFile,
  onToast: UseFileOptions["onToast"],
  handle?: FsFileHandle,
): Promise<void> {
  try {
    const format = formatFromPath(file.name);
    const streaming = (format === "csv" || format === "tsv") && file.size >= STREAM_PARSE_THRESHOLD;
    const bytes = new Uint8Array(await (streaming ? file.slice(0, 64 * 1024) : file).arrayBuffer());
    const content = decodeBrowserText(new TextDecoder("utf-8", { fatal: true }), bytes, streaming);
    const delimiter = format === "tsv" ? "\t" : detectDelimiter(content);
    const rows = streaming
      ? await parseCsvStream(streamBrowserText(file), delimiter, {
          totalBytes: file.size,
          onProgress: (ratio) => onToast(t("toastLoading", { percent: Math.round(ratio * 100) })),
        })
      : parseTableText(content, format, delimiter);
    adoptLoadedFile(rows, {
      fileName: file.name,
      delimiter,
      newline: detectNewline(content),
      encoding: browserTextEncoding(bytes),
      format,
    }, handle);
    onToast(t("toastLoaded"));
  } catch (error) {
    onToast(t(error instanceof UnsupportedBrowserEncoding ? "toastUnsupportedBrowserEncoding" : "toastLoadFailed"));
  }
}

function encodingForFormat(
  format: FileFormat,
  encoding: SheetMeta["encoding"],
): SheetMeta["encoding"] {
  return format === "json" || format === "yaml" ? "utf-8" : encoding;
}

function serializeOptions(meta: SheetMeta): SerializeOptions {
  return { sanitizeFormulas: meta.csvFormulaGuard, omitEmptyCells: meta.omitEmptyCells };
}

function saveErrorMessage(error: unknown): string {
  if (error instanceof UnsupportedBrowserEncoding ||
    (typeof error === "string" && error.includes("cannot represent"))) {
    return t("toastSaveFailedEncoding");
  }
  return t("toastSaveFailed");
}

type FsPermissionMode = "read" | "readwrite";

type FsWritable = {
  write: (data: string | Blob) => Promise<void>;
  close: () => Promise<void>;
};

type FsFileHandle = {
  name: string;
  createWritable: () => Promise<FsWritable>;
  getFile?: () => Promise<File>;
  queryPermission?: (descriptor?: { mode?: FsPermissionMode }) => Promise<PermissionState>;
  requestPermission?: (descriptor?: { mode?: FsPermissionMode }) => Promise<PermissionState>;
};

type SaveFilePickerType = {
  description?: string;
  accept: Record<string, string[]>;
};

type SaveFilePickerOptions = {
  suggestedName?: string;
  types?: SaveFilePickerType[];
};

type OpenFilePickerOptions = {
  multiple?: boolean;
  types?: SaveFilePickerType[];
};

type FsWindow = Window & {
  showSaveFilePicker?: (options?: SaveFilePickerOptions) => Promise<FsFileHandle>;
  showOpenFilePicker?: (options?: OpenFilePickerOptions) => Promise<FsFileHandle[]>;
};

function fsAccessWindow(): FsWindow | null {
  if (typeof window === "undefined") {
    return null;
  }
  const candidate = window as FsWindow;
  if (
    typeof candidate.showSaveFilePicker === "function" ||
    typeof candidate.showOpenFilePicker === "function"
  ) {
    return candidate;
  }
  return null;
}

function isPickerCancelled(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

async function hasWritePermission(handle: FsFileHandle): Promise<boolean> {
  const options = { mode: "readwrite" } as const;
  if (!handle.queryPermission || await handle.queryPermission(options) === "granted") {
    return true;
  }
  return await handle.requestPermission?.(options) === "granted";
}

function saveFilePickerTypes(): SaveFilePickerType[] {
  return [
    {
      description: "Plain text table",
      accept: {
        "text/csv": [".csv"],
        "text/tab-separated-values": [".tsv"],
        "text/markdown": [".md", ".markdown"],
        "application/json": [".json"],
        "application/x-yaml": [".yaml", ".yml"],
        "text/plain": [".txt"],
      },
    },
  ];
}

function openFilePickerTypes(): SaveFilePickerType[] {
  return saveFilePickerTypes();
}

async function writeFileHandle(handle: FsFileHandle, content: string): Promise<void> {
  const writable = await handle.createWritable();
  await writable.write(content);
  await writable.close();
}

function downloadText(content: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}
