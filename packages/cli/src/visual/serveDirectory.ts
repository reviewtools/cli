import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize, resolve, sep } from "node:path";

const contentTypes: Record<string, string> = {
  ".css": "text/css",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".json": "application/json",
  ".mjs": "text/javascript",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
  ".woff2": "font/woff2",
};

export interface DirectoryServer {
  origin: string;
  close: () => Promise<void>;
}

/** To this machine only, on a free port. */
export const serveDirectory = async (
  directory: string,
): Promise<DirectoryServer> => {
  const root = resolve(directory);
  const server = createServer((req, res) => {
    const send = async (): Promise<void> => {
      const { pathname } = new URL(req.url ?? "/", "http://localhost");
      const path = normalize(join(root, decodeURIComponent(pathname)));
      if (!path.startsWith(root + sep)) {
        throw new Error("Outside the directory");
      }
      const file = await readFile(path);
      res.setHeader(
        "Content-Type",
        contentTypes[extname(path)] ?? "application/octet-stream",
      );
      res.end(file);
    };
    send().catch(() => {
      res.statusCode = 404;
      res.end();
    });
  });
  await new Promise<void>((done, fail) => {
    server.once("error", fail);
    server.listen(0, "127.0.0.1", done);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No port");
  return {
    origin: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise((done) => {
        server.close(() => {
          done();
        });
        server.closeAllConnections();
      }),
  };
};
