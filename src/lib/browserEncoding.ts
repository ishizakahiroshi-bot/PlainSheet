import type { Encoding } from "../types/sheet";

export class UnsupportedBrowserEncoding extends Error {}

export function browserTextEncoding(bytes: Uint8Array): Encoding {
  return bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? "utf-8-bom" : "utf-8";
}

export function decodeBrowserText(
  decoder: TextDecoder,
  bytes?: Uint8Array,
  stream = false,
): string {
  let text: string;
  try {
    text = decoder.decode(bytes, { stream });
  } catch {
    throw new UnsupportedBrowserEncoding();
  }
  if (text.includes("\0")) {
    throw new UnsupportedBrowserEncoding();
  }
  return text;
}

export async function* streamBrowserText(file: Blob): AsyncGenerator<string> {
  const decoder = new TextDecoder("utf-8", { fatal: true });
  if (typeof file.stream !== "function") {
    yield decodeBrowserText(decoder, new Uint8Array(await file.arrayBuffer()));
    return;
  }

  const reader = file.stream().getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      yield decodeBrowserText(decoder, value, true);
    }
    yield decodeBrowserText(decoder);
  } finally {
    reader.releaseLock();
  }
}

export function encodeBrowserText(content: string, encoding: Encoding): string {
  if (encoding === "utf-8-bom") {
    return "\uFEFF" + content;
  }
  if (encoding !== "utf-8") {
    throw new UnsupportedBrowserEncoding();
  }
  return content;
}
