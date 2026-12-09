import { File } from "node:buffer";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { STREAM_PARSE_THRESHOLD } from "../lib/csv";
import { t } from "../lib/i18n";

vi.mock("../components/GlideSheet", () => ({ GlideSheet: () => null }));

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function handle(name: string, parts: ConstructorParameters<typeof File>[0] = [], close = async () => {}) {
  const write = vi.fn<(content: string) => Promise<void>>().mockResolvedValue(undefined);
  return {
    name,
    getFile: async () => new File(parts, name),
    createWritable: vi.fn(async () => ({ write, close })),
    write,
  };
}

function open(...handles: ReturnType<typeof handle>[]) {
  vi.stubGlobal("showOpenFilePicker", vi.fn(async () => [handles.shift()]));
}

async function openFile(name: string, firstCell: string) {
  fireEvent.click(screen.getByRole("button", { name: t("open") }));
  await waitFor(() => {
    expect(screen.getByRole("tab", { name, selected: true })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: t("formulaInput") })).toHaveValue(firstCell);
  });
}

function editCell(value: string) {
  const input = screen.getByRole("textbox", { name: t("formulaInput") });
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value } });
  fireEvent.keyDown(input, { key: "Enter" });
  fireEvent.blur(input);
}

function deferred() {
  let finish!: () => void;
  const promise = new Promise<void>((resolve) => { finish = resolve; });
  return { promise, finish };
}

describe("document file operations", () => {
  it("uses the selected document's file handle when tab names are the same", async () => {
    const first = handle("same.csv", ["one,col"]);
    const second = handle("same.csv", ["two,col"]);
    open(first, second);
    render(<App />);

    await openFile("same.csv", "one");
    editCell("edited");
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await openFile("same.csv", "two");
    expect(confirm).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("tab", { name: /● same\.csv/ }));
    expect(screen.getByRole("textbox", { name: t("formulaInput") })).toHaveValue("edited");
    fireEvent.click(screen.getByRole("button", { name: t("save") }));
    await waitFor(() => expect(first.write).toHaveBeenCalledWith("edited,col"));
    expect(second.write).not.toHaveBeenCalled();
  });

  it("pins a Save As across picker delays, tab switches, and newer edits", async () => {
    const first = handle("one.csv", ["one"]);
    const second = handle("two.csv", ["two"]);
    const destination = handle("saved.csv");
    const picker = deferred();
    vi.stubGlobal("showSaveFilePicker", async () => {
      await picker.promise;
      return destination;
    });
    open(first, second);
    render(<App />);

    await openFile("one.csv", "one");
    editCell("version one");
    fireEvent.click(screen.getByRole("button", { name: t("saveAs") }));
    editCell("version two");
    await openFile("two.csv", "two");
    editCell("second edit");
    await act(async () => picker.finish());

    expect(destination.write).toHaveBeenCalledWith("version one");
    expect(document.title).toBe("● two.csv");
    fireEvent.click(screen.getByRole("tab", { name: /● saved\.csv/ }));
    expect(screen.getByRole("textbox", { name: t("formulaInput") })).toHaveValue("version two");
    expect(document.title).toBe("● saved.csv");
    fireEvent.click(screen.getByRole("button", { name: t("save") }));
    await waitFor(() => expect(document.title).toBe("saved.csv"));
    expect(destination.write).toHaveBeenLastCalledWith("version two");
    expect(first.write).not.toHaveBeenCalled();
    expect(second.write).not.toHaveBeenCalled();
  });

  it("marks an unchanged inactive tab saved only after its write finishes", async () => {
    const write = deferred();
    const first = handle("one.csv", ["one"], () => write.promise);
    const second = handle("two.csv", ["two"]);
    open(first, second);
    render(<App />);
    await openFile("one.csv", "one");
    editCell("saved edit");
    fireEvent.click(screen.getByRole("button", { name: t("save") }));
    await waitFor(() => expect(first.write).toHaveBeenCalledWith("saved edit"));
    await openFile("two.csv", "two");
    editCell("unsaved edit");
    expect(screen.getByRole("tab", { name: /● one\.csv/ })).toBeInTheDocument();
    await act(async () => write.finish());
    expect(screen.getByRole("tab", { name: "one.csv", selected: false })).toBeInTheDocument();
    expect(document.title).toBe("● two.csv");
  });

  it("rejects legacy bytes without adopting a tab or its writable handle", async () => {
    const good = handle("same.csv", ["\uFEFFgood,データ"]);
    const legacy = handle("same.csv", [Uint8Array.of(0x82, 0xa0)]);
    open(good, legacy);
    render(<App />);
    await openFile("same.csv", "good");
    editCell("keep this");
    fireEvent.click(screen.getByRole("button", { name: t("open") }));
    expect(await screen.findByText(t("toastUnsupportedBrowserEncoding"))).toBeInTheDocument();
    expect(screen.getAllByRole("tab")).toHaveLength(1);
    expect(document.title).toBe("● same.csv");
    fireEvent.click(screen.getByRole("button", { name: t("save") }));
    await waitFor(() => expect(good.write).toHaveBeenCalledWith("\uFEFFkeep this,データ"));
    expect(legacy.createWritable).not.toHaveBeenCalled();
  });

  it("rejects invalid UTF-8 beyond the streaming delimiter sample", async () => {
    const legacy = handle("large.csv", [
      "a".repeat(64 * 1024 + 1),
      Uint8Array.of(0x82),
      "a".repeat(STREAM_PARSE_THRESHOLD),
    ]);
    open(legacy);
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: t("open") }));
    expect(await screen.findByText(t("toastUnsupportedBrowserEncoding"))).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "large.csv" })).not.toBeInTheDocument();
    expect(legacy.createWritable).not.toHaveBeenCalled();
  });
});
