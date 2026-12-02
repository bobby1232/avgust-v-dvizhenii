import { readFile } from "node:fs/promises";
import { join } from "node:path";

export async function welcomeBannerDataUrl(): Promise<string> {
  const banner = await readFile(join(process.cwd(), "public", "bot", "december-2026-welcome.jpg"));
  return `data:image/jpeg;base64,${banner.toString("base64")}`;
}
