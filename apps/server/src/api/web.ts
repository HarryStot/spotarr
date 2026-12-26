import { join, normalize } from "node:path";
import type { Handler } from "hono";

// Serves the built web UI (apps/web/dist). A file that exists is sent as is;
// any other path gets index.html, so a link straight to /shares/… opens the app,
// which then shows the right page.
export function serveWebApp(dir: string): Handler {
  return async (c) => {
    const path = normalize(join(dir, c.req.path));
    const file = Bun.file(path);
    if (path.startsWith(dir) && c.req.path !== "/" && (await file.exists())) {
      return new Response(file);
    }
    return new Response(Bun.file(join(dir, "index.html")));
  };
}

// Android's share sheet posts a form to /share. The web UI's service worker
// answers it on the phone; when it is not running yet, the form comes here: its
// texts go on to the page the same way. A picture needs the service worker.
export const receiveShare: Handler = async (c) => {
  const form = await c.req.formData();
  const query = new URLSearchParams();
  for (const name of ["title", "text", "url"]) {
    const value = form.get(name);
    if (typeof value === "string" && value) query.set(name, value);
  }
  return c.redirect(`/share?${query}`, 303);
};
