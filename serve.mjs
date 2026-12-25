#!/usr/bin/env node
// Zero-dependency local server. Webcam access requires localhost/127.0.0.1.
//
//   node serve.mjs          -> http://127.0.0.1:8130/
//   node serve.mjs 9000     -> http://127.0.0.1:9000/

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".wasm": "application/wasm",
  ".task": "application/octet-stream",
};

/** @param {string} root */
export function createStaticServer(root = here) {
  const rootDir = path.resolve(root);
  return http.createServer((req, res) => {
    try {
      const urlPath = decodeURIComponent(new URL(req.url || "/", "http://localhost").pathname);
      let filePath = path.normalize(path.join(rootDir, urlPath));
      const rel = path.relative(rootDir, filePath);
      if (rel.startsWith("..") || path.isAbsolute(rel)) {
        res.writeHead(403, { "Content-Type": "text/plain" }).end("forbidden");
        return;
      }
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, "index.html");
      }
      if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
        res.writeHead(404, { "Content-Type": "text/plain" }).end("not found: " + urlPath);
        return;
      }
      res.writeHead(200, {
        "Content-Type": MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream",
        "Cache-Control": "no-cache",
      });
      if (req.method === "HEAD") { res.end(); return; }
      fs.createReadStream(filePath).pipe(res);
    } catch (error) {
      res.writeHead(500, { "Content-Type": "text/plain" }).end(String(error));
    }
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.argv[2] || 8130);
  createStaticServer(here).listen(port, "127.0.0.1", () => {
    console.log(`GNM Essence serving ${here}`);
    console.log(`Open http://127.0.0.1:${port}/`);
  });
}
