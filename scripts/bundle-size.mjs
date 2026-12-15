import { readFile, readdir } from "node:fs/promises";
import { extname, join } from "node:path";
import { gzipSync } from "node:zlib";

const sizes = new Map();
for (const path of await readdir("dist", { recursive: true, withFileTypes: true })) {
  if (!path.isFile()) continue;
  const bytes = await readFile(join(path.parentPath, path.name));
  const ext = extname(path.name);
  // Fonts are already compressed. Report gzip for text assets only.
  const transfer = ext === ".woff2" ? bytes.length : gzipSync(bytes).length;
  for (const key of [ext, "all"]) {
    const row = sizes.get(key) ?? { files: 0, rawBytes: 0, compressedBytes: 0 };
    row.files++;
    row.rawBytes += bytes.length;
    row.compressedBytes += transfer;
    sizes.set(key, row);
  }
}
console.table(Object.fromEntries(sizes));
