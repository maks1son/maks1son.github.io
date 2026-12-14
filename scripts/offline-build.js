import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

const digest = (data) => createHash("sha256").update(data).digest("hex");
export function generateOffline(dist) {
  const read = (name) => readFileSync(join(dist, name));
  const worker = readFileSync(
    new URL("../src/night/offline-worker.js", import.meta.url),
    "utf8",
  );
  const files = [
    "manifest.webmanifest",
    "templates/rusocenka_apartment_template.docx",
    "images/dashboard-hero.jpg",
    "images/rusocenka-emblem.png",
    "fonts/manrope-cyrillic.woff2",
    "fonts/manrope-latin.woff2",
    "ocr/rus-v1/rus.traineddata.gz",
    ...readdirSync(join(dist, "assets")).map((file) => "assets/" + file),
    ...readdirSync(join(dist, "map/togliatti"))
      .filter((name) =>
        /^(index\.html|licenses\.txt|manifest\.json|togliatti-[a-f0-9]{12}\.bin)$/.test(
          name,
        ),
      )
      .map((file) => "map/togliatti/" + file),
  ].sort();
  const entry = (path) => {
    const data = read(path);
    return { path, size: data.length, sha256: digest(data) };
  };
  const manifest = files.map(entry);
  const html = read("index.html").toString();
  const version = digest(worker + html + JSON.stringify(manifest));
  writeFileSync(
    join(dist, "index.html"),
    html.replace(
      "</head>",
      `  <meta name="rusocenka-build" content="${version}">\n</head>`,
    ),
  );
  manifest.push(entry("index.html"));
  writeFileSync(
    join(dist, "rusocenka-offline.js"),
    worker.replace("__OFFLINE_MANIFEST__", () =>
      JSON.stringify({ version, files: manifest }),
    ),
  );
}
export const offlineBuild = {
  name: "rusocenka-offline",
  apply: "build",
  writeBundle({ dir }) {
    generateOffline(resolve(dir));
  },
};

// Vite otherwise serves .gz as transfer compression. OCR needs the compressed
// bytes themselves and the offline manifest validates that exact payload.
export function serveOcr(server) {
  const name = "ocr/rus-v1/rus.traineddata.gz";
  server.middlewares.use((req, res, next) => {
    if (req.url?.split("?")[0] !== "/" + name) return next();
    const folder =
      server.httpServer && server.config.isProduction
        ? server.config.build.outDir
        : server.config.publicDir;
    const data = readFileSync(join(folder, name));
    res.writeHead(200, {
      "Content-Type": "application/gzip",
      "Content-Length": data.length,
    });
    res.end(data);
  });
}
