// Mac app shell: shows the web app's exported files in its own window, fully offline.
const { app, BrowserWindow, protocol, net } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

// A private "app://" address, treated like a secure website so the splitter can use threads.
protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

const TYPES = {
  ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".wasm": "application/wasm", ".json": "application/json", ".svg": "image/svg+xml",
  ".ico": "image/x-icon", ".woff2": "font/woff2", ".txt": "text/plain",
};

async function serve(req) {
  const pathname = decodeURIComponent(new URL(req.url).pathname);
  // models/ sits beside the site so the big model file isn't copied into every web build.
  const root = path.join(__dirname, pathname.startsWith("/models/") ? "" : "site");
  let file = path.join(root, pathname);
  if (!file.startsWith(root)) return new Response("Not found", { status: 404 });
  if (pathname.endsWith("/")) file = path.join(file, "index.html");

  const res = await net.fetch(pathToFileURL(file).toString());
  const headers = new Headers(res.headers);
  const type = TYPES[path.extname(file)];
  if (type) headers.set("Content-Type", type);
  // Cross-origin isolation: lets the splitter run on several CPU cores at once.
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  headers.set("Cross-Origin-Embedder-Policy", "require-corp");
  return new Response(res.body, { status: res.status, headers });
}

app.whenReady().then(() => {
  protocol.handle("app", serve);
  const win = new BrowserWindow({ width: 760, height: 980, backgroundColor: "#111111", title: "Stem Splitter" });
  win.loadURL("app://stems/");
});

app.on("window-all-closed", () => app.quit());
