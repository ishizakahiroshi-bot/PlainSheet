import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import App from "../App";
import { setLocale } from "../lib/i18n";
import { loadSettings, SETTINGS_STORAGE_KEY } from "../lib/settings";

afterEach(() => {
  setLocale("ja");
  document.documentElement.lang = "ja";
  localStorage.removeItem(SETTINGS_STORAGE_KEY);
  vi.unstubAllGlobals();
});

it("switches the open settings and the rest of the UI immediately, and persists the choice", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  setLocale("ja");
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "設定" }));
  fireEvent.change(screen.getByRole("combobox", { name: "言語" }), { target: { value: "en" } });
  expect(screen.getByRole("dialog", { name: "Settings" })).toBeVisible();
  expect(screen.getByRole("combobox", { name: "Language" })).toHaveValue("en");
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(screen.getByRole("button", { name: "Settings" })).toBeVisible();
  expect(document.documentElement.lang).toBe("en");
  expect(loadSettings().locale).toBe("en");
});
