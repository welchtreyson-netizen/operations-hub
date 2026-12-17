import {
  readFileSync,
  writeFileSync,
  copyFileSync,
  mkdirSync,
  existsSync,
  readdirSync,
} from "node:fs";
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const read = (path) => readFileSync(path, "utf8");
const out = "dist/";
mkdirSync(out + "icons", { recursive: true });
const write = (path, value) => writeFileSync(out + path, value);
const copy = (path, target) => copyFileSync(path, out + target);
const modules = [
  "web/app.js",
  "web/ui.js",
  "server/domain.js",
  "scripts/simulate.js",
  "web/workspace.js",
  "server/ledger.js",
  "server/agents.js",
  "server/routing.js",
  "server/workspace.js",
  "server/attribution.js",
];
const sources = modules.map((path) => read(path)).join("\n");
for (const path of modules) {
  let code = read(path);
  if (path === "web/ui.js") {
    code = code
      .replace("url(/icons/", "url(./icons/")
      .replace(
        /export async function api[\s\S]*?(?=export function bind)/,
        'export { simulate as api } from "./simulate.js";\n',
      );
    if (code.includes("fetch("))
      throw Error("Unexpected remote API dependency");
  }
  if (path === "server/workspace.js") {
    write("state.js", code);
    continue;
  }
  if (path === "server/domain.js")
    code = code.replace('"./workspace.js"', '"./state.js"');
  write(path.split("/").at(-1), code);
}
for (const path of ["base.css", "style.css", "workspace.css"]) {
  if (existsSync("web/" + path))
    write(
      path,
      read("web/" + path)
        .replaceAll('url("/', 'url("./')
        .replaceAll("url('/", "url('./"),
    );
}
const iconRoot = "node_modules/@phosphor-icons/core/assets/";
for (const weight of ["regular", "fill"]) {
  for (const file of readdirSync(iconRoot + weight)) {
    if (
      file.endsWith(".svg") &&
      sources.includes('"' + file.slice(0, -4) + '"')
    )
      copy(iconRoot + weight + "/" + file, "icons/" + file);
  }
}
const fonts = { "ibm-plex-sans": "sans" };
for (const [name, target] of Object.entries(fonts)) {
  const base = "node_modules/@fontsource-variable/" + name + "/";
  copy(base + "files/" + name + "-latin-wght-normal.woff2", target + ".woff2");
  copy(base + "LICENSE", name + "-license.txt");
}
for (const ext of ["js", "wasm"])
  copy(
    "node_modules/sql.js/dist/sql-wasm-browser." + ext,
    "sql-wasm-browser." + ext,
  );
copy("node_modules/sql.js/LICENSE", "sqlite-js-license.txt");
copy("node_modules/@phosphor-icons/core/LICENSE", "icons-license.txt");
const banner =
  '<div class="demo-notice"><a href="/demos/">← All demos</a><span>Interactive demo · Fictional data · Changes reset on reload</span><a href="https://github.com/welchtreyson-netizen/' +
  pkg.name +
  '">Source ↗</a></div>';
const html = read("web/index.html")
  .replace('href="/style.css"', 'href="./style.css"')
  .replace("<body>", "<body>" + banner)
  .replace('src="/app.js"', 'src="./app.js"')
  .replace(
    "</head>",
    '<link rel="stylesheet" href="./notice.css"><script src="./sql-wasm-browser.js"></script></head>',
  );
write("index.html", html);
copy("scripts/notice.css", "notice.css");
