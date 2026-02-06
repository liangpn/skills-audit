import fs from "node:fs/promises";

export async function readTextFileUtf8(path: string, maxBytes: number) {
  const metadata = await fs.stat(path).catch((error) => {
    throw new Error(`stat ${path}: ${error instanceof Error ? error.message : String(error)}`);
  });
  if (!metadata.isFile()) {
    throw new Error(`not a file: ${path}`);
  }
  if (metadata.size > maxBytes) {
    throw new Error(`file too large: ${metadata.size} bytes`);
  }

  const bytes = await fs.readFile(path).catch((error) => {
    throw new Error(`read ${path}: ${error instanceof Error ? error.message : String(error)}`);
  });
  if (bytes.length > maxBytes) {
    throw new Error(`file too large: ${bytes.length} bytes`);
  }

  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    return decoder.decode(bytes);
  } catch (error) {
    throw new Error(
      `file is not valid UTF-8: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

