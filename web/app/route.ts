import { readFile } from "node:fs/promises";
import path from "node:path";

// Only Home is public. Login and the private planner never load the prototype's auth scripts.
export const dynamic = "force-static";
export async function GET() {
  const cwd = process.cwd();
  const root = path.basename(cwd) === "web" ? path.dirname(cwd) : cwd;
  const html = await readFile(
    path.join(root, "design/source/home.html"),
    "utf8",
  );
  return new Response(
    html
      .replace(
        "</head>",
        "<link rel='stylesheet' href='/navigation.css'><style>.account-link,[data-start]{visibility:hidden}body.session-ready .account-link,body.session-ready [data-start]{visibility:visible}</style></head>",
      )
      .replaceAll("'Login.html'", "'/login'")
      .replace("</body>", '<script src="/home-session.js"></script></body>'),
    {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    },
  );
}
