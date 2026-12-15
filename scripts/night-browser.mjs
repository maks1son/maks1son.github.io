// Run against the local production preview using a fresh, disposable context.
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import JSZip from "jszip";
const require = createRequire(import.meta.url);
const { chromium } = require(
  process.env.PLAYWRIGHT_PATH ||
    join(
      homedir(),
      "Library/Application Support/BrowserTests/node_modules/playwright",
    ),
);
const url = process.argv[2] || "http://127.0.0.1:58485/";
const local = ["localhost", "127.0.0.1"].includes(new URL(url).hostname);
const browser = await chromium.launch({ headless: true });
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 840 } });
  const errors = [];
  p.on("pageerror", (err) => errors.push(err.message));
  p.on("response", (r) => {
    if (r.status() >= 400 && r.url().startsWith(url)) errors.push(r.url());
  });
  const wait = (ms) => p.waitForTimeout(ms || 500);
  p.setDefaultTimeout(7500);
  await p.goto(url);
  await p.waitForSelector(".nav-item");
  const nav = async (title) => {
    await p
      .locator('button[title="' + title + '"]')
      .first()
      .evaluate((x) => x.click());
    await wait();
  };
  for (const delay of [510, 65, 215]) {
    await p.mouse.move(22, 210);
    await wait(delay);
    if (delay > 500) await p.waitForSelector("#app-sidebar.is-expanded");
    await p.mouse.move(660, 310);
    const count = await p.evaluate(async () => {
      let visible = 0;
      for (let i = 0; i < 32; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        for (const node of document.querySelectorAll(
          "#app-sidebar :is(.nav-label,.brand-title,.profile-info,.theme-pill-label,.role-toggle-pills)",
        )) {
          const s = getComputedStyle(node);
          if (s.visibility === "visible" && Number(s.opacity) > 0) visible++;
        }
      }
      return visible;
    });
    assert.equal(count, 0, "visible label during collapse");
  }
  console.log("Sidebar: 96 frames OK");
  await nav("База аналогов");
  await p.waitForSelector('[data-ls-action="examples"]');
  assert.equal(await p.locator("[data-ls-row]").count(), 0, "учебные цены не смешаны с рабочими");
  await p.locator('[data-ls-action="examples"]').click();
  await p.waitForSelector("[data-ls-toggle]");
  const first = p.locator("[data-ls-toggle]").first();
  await first.check();
  assert.equal(await first.isChecked(), true);
  await first.uncheck();
  await p.locator("[data-ls-query]").fill("Победы");
  await wait();
  assert.match(await p.locator(".ls-list").innerText(), /Победы/);
  await p.locator("[data-ls-query]").fill("");
  await wait();
  await p.locator('[data-ls-action="examples"]').click();
  assert.equal(await p.locator("[data-ls-row]").count(), 0, "вернулись в рабочую базу");
  await nav("Карта");
  await p.waitForSelector("canvas", { state: "visible" });
  await nav("Готовый документ");
  if (local) {
    for (const [key, file] of [
      ["word", "word/document.xml"],
      ["excel", "xl/workbook.xml"],
    ]) {
      const [dl] = await Promise.all([
        p.waitForEvent("download"),
        p.locator("#btn-export-" + key + "-sidebar").click(),
      ]);
      const chunks = [];
      for await (const chunk of await dl.createReadStream()) chunks.push(chunk);
      const archive = await JSZip.loadAsync(Buffer.concat(chunks), {
        checkCRC32: true,
      });
      assert.ok(archive.file(file));
      console.log("export", key, "OK");
    }
  }
  if (process.env.MATRIX) {
    for (const theme of ["light", "dark"]) {
      if (theme === "dark")
        await p.locator("#btn-sidebar-theme-toggle").evaluate((x) => x.click());
      for (const width of [390, 768, 1366, 1920]) {
        await p.setViewportSize({ width, height: 844 });
        for (const title of [
          "Моя работа",
          "База аналогов",
          "Объект оценки",
          "Аналоги и поправки",
          "Расчёт и доли",
          "Готовый документ",
          "Настройки",
        ]) {
          await nav(title);
          assert.equal(
            await p.evaluate(() => document.documentElement.scrollWidth),
            width,
            title,
          );
        }
        console.log("layout", theme, width);
      }
    }
  }
  if (local && process.env.STRESS) {
    const asset = readdirSync("dist/assets").find((n) =>
      /^listing-repository-.{8}\.js$/.test(n),
    );
    await nav("База аналогов");
    await p.evaluate(
      async (path) => (window.repo = (await import(path)).listingRepository),
      "/assets/" + asset,
    );
    await p.evaluate(async () => {
      let sample = (await repo.list()).find((o) =>
          o.address.includes("Победы"),
        ),
        cases = JSON.parse(localStorage.rosocenka_cases_v4);
      while (cases.length < 100)
        cases.push({
          ...cases[0],
          id: "case_load_" + cases.length,
          number: "LOAD-" + cases.length,
        });
      localStorage.rosocenka_cases_v4 = JSON.stringify(cases);
      let d = await new Promise(
          (r) =>
            (indexedDB.open("rusocenka_listings").onsuccess = (e) =>
              r(e.target.result)),
        ),
        tx = d.transaction("listings", "readwrite");
      // The 27 built-in examples are now an isolated set. Preserve exactly
      // 10,000 searchable working rows, including a real-address query.
      for (let i = 0; i < 10000; i++) {
        let id = "l_load_" + i,
          address = i === 0 ? sample.address : "Тольятти, Тестовая, " + i;
        tx.objectStore("listings").put({
          ...sample,
          demo: false,
          manual: true,
          id,
          address,
          observations: sample.observations.map((o) => ({
            ...o,
            address,
            id,
            observationId: "o_" + i,
          })),
        });
      }
      await new Promise((r) => {
        tx.oncomplete = r;
      });
      d.close();
    });
    await p.reload();
    await wait(800);
    let start = Date.now();
    await nav("База аналогов");
    await p.waitForSelector(".ls-row", { timeout: 12000 });
    assert.match((await p.locator(".ls-summary").innerText()).replace(/\s/g,""), /Предложений:10000/);
    console.log(
      "load",
      Date.now() - start,
      await p.locator(".ls-summary").innerText(),
      await p.locator(".ls-row").count(),
    );
    console.log(
      await p.evaluate(async () => {
        let el = document.querySelector("[data-ls-query]"),
          list = document.querySelector(".ls-list"),
          times = [];
        for (let value of [
          "Тестовая",
          "Тестовая 88",
          "Тестовая 889",
          "Тестовая 8899",
          "Победы",
          "",
          "Тестовая 51",
          "Тестовая 513",
          "Тестовая 5132",
        ]) {
          let t = performance.now();
          await new Promise((r) => {
            let obs = new MutationObserver(() => {
              obs.disconnect();
              requestAnimationFrame(() => requestAnimationFrame(r));
            });
            obs.observe(list, { subtree: true, childList: true });
            el.value = value;
            el.dispatchEvent(new Event("input", { bubbles: true }));
            setTimeout(r, 2000);
          });
          times.push(Math.round(performance.now() - t));
        }
        return times;
      }),
    );
    await nav("Объект оценки");
    let photos = await p.evaluate(() => {
      let c = document.createElement("canvas");
      c.width = 1280;
      c.height = 960;
      let ctx = c.getContext("2d");
      return Array.from({ length: 40 }, (_, i) => {
        ctx.fillStyle = "hsl(" + i * 9 + " 40% 55%)";
        ctx.fillRect(0, 0, 1280, 960);
        ctx.fillStyle = "white";
        ctx.font = "80px Arial";
        ctx.fillText("Осмотр " + i, 80, 110);
        return c.toDataURL("image/jpeg").split(",")[1];
      });
    });
    await p
      .locator("#input-upload-photos")
      .setInputFiles(
        photos.map((s, i) => ({
          name: i + ".jpg",
          mimeType: "image/jpeg",
          buffer: Buffer.from(s, "base64"),
        })),
      );
    await wait(3000);
    console.log(
      await p.evaluate(() => [
        document.querySelectorAll("img").length,
        document.body.innerText.match(/.{0,14}40.{0,23}/g)?.slice(-4),
        document.querySelector("dialog[open]")?.innerText.slice(0, 120),
      ]),
    );
    let session = await p.context().newCDPSession(p);
    let heap = async () => {
      await session.send("HeapProfiler.collectGarbage");
      return Math.round(
        (await session.send("Runtime.getHeapUsage")).usedSize / 1048576,
      );
    };
    for (let i = 0; i < 20; i++) {
      await nav(i % 2 ? "Объект оценки" : "Карта");
      if (i % 4 === 3)
        console.log(i + 1, await heap(), await p.locator("img").count());
    }
  }
  if (local) {
    await p.evaluate(async () => {
      await navigator.serviceWorker.register("/rusocenka-offline.js");
      await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((_, j) =>
          setTimeout(() => j(Error("offline timeout")), 20000),
        ),
      ]);
    });
    await p.context().setOffline(true);
    await p.reload();
    await p.waitForSelector(".nav-item");
    console.log("offline OK");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
