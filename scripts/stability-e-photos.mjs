// Re-create only the labelled *input* cards in a blank Chromium page. The Office
// audit will first require a byte-identical match to the original ZIP records,
// then verify the recompressed report photographs against all reference labels.
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve,join } from "node:path";
import { syntheticImage } from "./next-e-browser.mjs";
const dir=resolve(process.env.QA_DIR || "artifacts/stability-e","inputs");
await mkdir(dir,{recursive:true});
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || "playwright");
const browser=await chromium.launch();
try {
  const page=await browser.newPage({locale:"ru-RU",viewport:{width:1440,height:940}});
  await page.route("**/*",route=>route.abort());
  for(const name of ["E01","E02","E03","E03-2","E03-3","E04","E05","E06","E07","E08"]) {
    const file=await syntheticImage(page,"Фото "+name,{
      mimeType:"image/jpeg",...(name.includes("-")?{width:540,height:720}:{})
    });
    await writeFile(join(dir,file.name),file.buffer);
  }
} finally { await browser.close(); }
