import type { ComponentProps } from "react";
import { File } from "node:buffer";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import App from "../App";
import type { GlideSheet } from "../components/GlideSheet";
import { t } from "../lib/i18n";

vi.mock("../components/GlideSheet", () => ({
  GlideSheet: (props: ComponentProps<typeof GlideSheet>) => (
    <div>
      <output data-testid="grid-rows">{JSON.stringify(props.rows)}</output>
      <button onClick={() => props.onOpenContextMenu("column", 0, 0, 16, 16)}>Column A menu</button>
      <button onClick={() => props.onOpenContextMenu("cell", 0, 1, 16, 16)}>B1 menu</button>
      <button onClick={() => props.onSelectionChange(
        { row: 2, col: 1 },
        { startRow: 0, startCol: 1, endRow: 2, endCol: 1 },
      )}>Select visible B cells</button>
      <button onClick={props.onCut}>Grid cut</button>
      <button onClick={props.onClear}>Grid delete</button>
      <button onClick={() => props.onPasteGrid(0, 1, [["x"], ["y"], ["excess"]])}>Grid paste</button>
    </div>
  ),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

function menu(name: string) {
  fireEvent.click(screen.getByRole("menuitem", { name }));
}

function expectRows(rows: string[][]) {
  expect(screen.getByTestId("grid-rows").textContent).toBe(JSON.stringify(rows));
}

async function setup() {
  const file = new File(["keep,one\nhide,two\nkeep,three"], "rows.csv");
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("showOpenFilePicker", async () => [{ getFile: async () => file }]);
  vi.stubGlobal("navigator", Object.assign(Object.create(window.navigator), {
    clipboard: { writeText, readText: async () => "m\nn" },
  }));
  render(<App />);
  click(t("open"));
  await screen.findByTestId("grid-rows");
  click("Column A menu");
  menu(t("filter"));
  fireEvent.click(screen.getByRole("checkbox", { name: "hide" }));
  click(t("filterApply"));
  expect(screen.getByText(t("visibleRows", { visible: 2, total: 3, cols: 2 }))).toBeInTheDocument();
  return { writeText };
}

it("copies, cuts, and clears only selected visible cells", async () => {
  const { writeText } = await setup();
  click("Select visible B cells");
  click(t("aiCopy"));
  await waitFor(() => expect(writeText).toHaveBeenLastCalledWith("one\nthree"));
  expect(screen.getByText(t("selectedRange", { rows: 2, cols: 1 }))).toBeInTheDocument();
  expectRows([["keep", "one"], ["keep", "three"]]);
  click("Grid cut");
  await waitFor(() => expectRows([["keep", ""], ["keep", ""]]));
  expect(writeText).toHaveBeenCalledTimes(2);
  click(t("undo"));
  expectRows([["keep", "one"], ["keep", "three"]]);
  click("Select visible B cells");
  click("Grid delete");
  expectRows([["keep", ""], ["keep", ""]]);
  click("Column A menu");
  menu(t("filterClear"));
  expectRows([["keep", ""], ["hide", "two"], ["keep", ""]]);
});

it("pastes into successive visible rows from the grid and context menu", async () => {
  await setup();
  click("Grid paste");
  expectRows([["keep", "x"], ["keep", "y"]]);
  expect(screen.getByText(t("toastPastedVisibleRange", { rows: 2, cols: 1 }))).toBeInTheDocument();
  click("B1 menu");
  menu(t("paste"));
  await waitFor(() => expectRows([["keep", "m"], ["keep", "n"]]));
  click("Column A menu");
  menu(t("filterClear"));
  expectRows([["keep", "m"], ["hide", "two"], ["keep", "n"]]);
});

it("edits an active filter without clearing it and can restore a zero-row view", async () => {
  await setup();
  click("Column A menu");
  expect(screen.getByRole("menuitem", { name: t("filterClear") })).toBeInTheDocument();
  menu(t("filterEdit"));
  expect(screen.getByRole("checkbox", { name: "keep" })).toBeChecked();
  expect(screen.getByRole("checkbox", { name: "hide" })).not.toBeChecked();
  fireEvent.click(screen.getByRole("checkbox", { name: "keep" }));
  click(t("filterApply"));
  expect(screen.getByText(t("visibleRows", { visible: 0, total: 3, cols: 2 }))).toBeInTheDocument();
  expectRows([]);
  const label = t("filteredColumns", { columns: "A" });
  click(`${t("filterAll")} (${label})`);
  expectRows([["keep", "one"], ["hide", "two"], ["keep", "three"]]);
});
