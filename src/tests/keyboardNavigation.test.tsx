import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { HelpModal } from "../components/HelpModal";
import { SettingsModal } from "../components/SettingsModal";
import { TabBar } from "../components/TabBar";
import { createDocument } from "../hooks/useDocuments";
import { setLocale } from "../lib/i18n";

describe("keyboard navigation", () => {
  beforeEach(() => setLocale("en"));
  afterEach(() => setLocale("ja"));

  it("moves the active and focused tab together, including wrapping and Home/End", () => {
    const docs = ["first.csv", "middle.csv", "last.csv"].map((fileName) => createDocument([[""]], { fileName }));
    function Harness() {
      const [activeId, select] = useState(docs[0]!.id);
      return <TabBar documents={docs} activeId={activeId} onSelect={select} onClose={vi.fn()} onNew={vi.fn()} />;
    }
    render(<Harness />);
    const tabs = screen.getAllByRole("tab");
    tabs[0]!.focus();
    for (const [key, next] of [["ArrowLeft", 2], ["ArrowRight", 0], ["ArrowRight", 1], ["End", 2], ["Home", 0]] as const) {
      fireEvent.keyDown(document.activeElement!, { key });
      expect(tabs[next]).toHaveFocus();
      tabs.forEach((tab, index) => {
        expect(tab).toHaveAttribute("tabindex", next === index ? "0" : "-1");
        expect(tab).toHaveAttribute("aria-selected", next === index ? "true" : "false");
      });
    }
  });

  it("initializes, traps and restores focus in each modal", () => {
    const action = vi.fn();
    function Harness() {
      const [open, setOpen] = useState<"settings" | "help" | "confirm" | null>(null);
      const close = () => setOpen(null);
      const [zebra, setZebra] = useState(true);
      return (
        <>
          <button onClick={() => setOpen("settings")}>Settings opener</button>
          <button onClick={() => setOpen("help")}>Help opener</button>
          <button onClick={() => setOpen("confirm")}>Confirm opener</button>
          <SettingsModal
            open={open === "settings"}
            encoding="utf-8"
            newline="LF"
            zebra={zebra}
            headerHighlight
            csvFormulaGuard={false}
            omitEmptyCells={false}
            theme="light"
            locale="en"
            onEncodingChange={action}
            onNewlineChange={action}
            onZebraChange={setZebra}
            onHeaderHighlightChange={action}
            onCsvFormulaGuardChange={action}
            onOmitEmptyCellsChange={action}
            onThemeChange={action}
            onLocaleChange={action}
            onClose={close}
          />
          <HelpModal open={open === "help"} onClose={close} />
          <ConfirmDialog open={open === "confirm"} onConfirm={action} onCancel={close} />
        </>
      );
    }
    render(<Harness />);
    const settings = screen.getByRole("button", { name: "Settings opener" });
    settings.focus();
    fireEvent.click(settings);
    let dialog = within(screen.getByRole("dialog", { name: "Settings" }));
    const encoding = dialog.getByRole("combobox", { name: "Encoding" });
    const close = dialog.getByRole("button", { name: "Close" });
    expect(encoding).toHaveFocus();
    fireEvent.keyDown(encoding, { key: "Tab", shiftKey: true });
    expect(close).toHaveFocus();
    fireEvent.keyDown(close, { key: "Tab" });
    expect(encoding).toHaveFocus();
    const zebra = dialog.getByRole("checkbox", { name: "Zebra" });
    zebra.focus();
    fireEvent.click(zebra);
    expect(zebra).toHaveFocus();
    fireEvent.keyDown(zebra, { key: "Escape" });
    expect(settings).toHaveFocus();

    const help = screen.getByRole("button", { name: "Help opener" });
    help.focus();
    fireEvent.click(help);
    dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByRole("button", { name: "Close" })).toHaveFocus();
    fireEvent.click(dialog.getByRole("button", { name: "Close" }));
    expect(help).toHaveFocus();

    const confirm = screen.getByRole("button", { name: "Confirm opener" });
    confirm.focus();
    fireEvent.click(confirm);
    dialog = within(screen.getByRole("dialog"));
    const cancel = dialog.getByRole("button", { name: "Cancel" });
    const deletion = dialog.getByRole("button", { name: "Delete" });
    expect(cancel).toHaveFocus();
    settings.focus();
    expect(cancel).toHaveFocus();
    fireEvent.keyDown(cancel, { key: "Tab", shiftKey: true });
    expect(deletion).toHaveFocus();
    fireEvent.keyDown(deletion, { key: "Escape" });
    expect(confirm).toHaveFocus();
    expect(action).not.toHaveBeenCalled();
  });
});
