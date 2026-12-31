import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createBroadcastLink } from "./broadcast-link.mjs";

const files = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/studio.css", ["studio.css", "text/css; charset=utf-8"]],
  ["/studio.mjs", ["studio.mjs", "text/javascript; charset=utf-8"]],
  ...["navigation", "favorites", "i18n", "es", "en", "sequence-editor"].map(name =>
    [`/${name}.mjs`, [`${name}.mjs`, "text/javascript; charset=utf-8"]]),
  ["/motion.mjs", ["motion.mjs", "text/javascript; charset=utf-8"]],
  ["/tracking-worker.js", ["tracking-worker.js", "text/javascript; charset=utf-8"]],
  ["/neon-sign.mjs", ["../neon-sign.mjs", "text/javascript; charset=utf-8"]],
  ["/scene.mjs", ["scene.mjs", "text/javascript; charset=utf-8"]],
  ["/likes.mjs", ["likes.mjs", "text/javascript; charset=utf-8"]],
  ["/transformations.mjs", ["transformations.mjs", "text/javascript; charset=utf-8"]],
  ["/accessories.mjs", ["accessories.mjs", "text/javascript; charset=utf-8"]],
  ["/link-publisher.mjs", ["link-publisher.mjs", "text/javascript; charset=utf-8"]],
  ["/favicon.ico", ["../../tools/windows/icons/AvatarStudio.ico", "image/x-icon"]],
  ["/capture.ico", ["../../tools/windows/icons/AvatarCapture.ico", "image/x-icon"]],
  ["/controls.ico", ["../../tools/windows/icons/AvatarControls.ico", "image/x-icon"]]
]);
const port = Number(process.env.AVATAR_STUDIO_PORT || 4173);
const broadcastPort = Number(process.env.MASTERREC_BROADCAST_PORT || 4790);
const browserControlsTitle = `Avatar Live Controls (Studio ${randomBytes(8).toString("hex")})`;
const broadcastLink = createBroadcastLink();
let browserPinningAvailable = false;
let browserPinning;

function startBrowserPinning() {
  if (process.platform !== "win32") return;
  browserPinning ??= new Promise((resolve) => {
    const powershell = join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    const launcher = fileURLToPath(new URL("Launch-Avatar-Studio.ps1", import.meta.url));
    const watcher = spawn(powershell, ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass",
      "-File", launcher, "-ServerProcessId", String(process.pid), "-BrowserControlsTitle", browserControlsTitle],
    { windowsHide: true, stdio: ["ignore", "pipe", "inherit"] });
    const timeout = setTimeout(resolve, 3500);
    const ready = () => {
      clearTimeout(timeout);
      resolve();
    };
    let output = "";
    watcher.stdout.setEncoding("utf8");
    watcher.stdout.on("data", (chunk) => {
      output += chunk;
      if (!output.includes("avatar-browser-pinning-ready")) return;
      browserPinningAvailable = true;
      ready();
    });
    watcher.on("error", (error) => {
      console.error("Could not start automatic browser pinning.", error);
      ready();
    });
    watcher.on("exit", () => {
      browserPinningAvailable = false;
      browserPinning = undefined;
      ready();
    });
  });
  return browserPinning;
}

createServer(async (request, response) => {
  const host = request.headers.host;
  if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) {
    response.writeHead(403).end();
    return;
  }
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("X-Content-Type-Options", "nosniff");
  const path = request.url.split("?")[0];
  if (path === "/broadcast-link/likes" && request.method === "GET" &&
      request.headers["x-avatar-publisher"] === broadcastLink.publisherToken && !request.headers.origin) {
    try {
      const result = await fetch(`http://127.0.0.1:${broadcastPort}/avatar-likes`, {
        headers: { "x-masterrec-link": "receiver" }, redirect: "error", signal: AbortSignal.timeout(1000)
      });
      if (!result.ok) throw new Error();
      const sample = await result.json();
      response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(sample));
    } catch { response.writeHead(503).end(); }
    return;
  }
  if (path.startsWith("/broadcast-link/")) return broadcastLink.handle(request, response, path);
  if (path === "/healthz" && request.method === "GET") {
    response.writeHead(200, { "Content-Type": "text/plain" }).end("avatar-studio-window-v1");
    return;
  }
  let file = files.get(path);
  // A running server can outlive an update. Only expose new direct studio imports.
  if (!file && /^\/[a-zA-Z0-9_-]+\.mjs$/.test(path)) {
    try {
      const source = await readFile(new URL("./studio.mjs", import.meta.url), "utf8");
      for (const [, name] of source.matchAll(/\bfrom\s+["']\.\/([a-zA-Z0-9_-]+\.mjs)["']/g)) {
        if (path === "/" + name) {
          file = [name, "text/javascript; charset=utf-8"];
          break;
        }
      }
    } catch {
      response.writeHead(500).end();
      return;
    }
  }
  if (!file) {
    response.writeHead(404).end();
    return;
  }
  if (request.method !== "GET") {
    response.writeHead(405, { Allow: "GET" }).end();
    return;
  }
  try {
    let content = await readFile(new URL(file[0], import.meta.url));
    if (path === "/") content = content.toString().replace("</head>",
      `  <meta name="avatar-publisher" content="${broadcastLink.publisherToken}">\n</head>`);
    if (path === "/" && new URLSearchParams(request.url.split("?")[1]).get("pin-controls") !== "1") {
      await startBrowserPinning();
      if (browserPinningAvailable) {
        const marker = `<meta name="avatar-browser-controls-title" content="${browserControlsTitle}">`;
        content = content.toString().replace("</head>", `  ${marker}\n</head>`);
      }
    }
    response.writeHead(200, { "Content-Type": file[1] });
    response.end(content);
  } catch (error) {
    console.error(error);
    response.writeHead(500).end();
  }
}).listen(port, "127.0.0.1", () => {
  console.log(`Avatar Studio is open at http://127.0.0.1:${port}`);
});
