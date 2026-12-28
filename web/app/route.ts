import { readFile } from 'node:fs/promises'
import path from 'node:path'

// Serve the self-contained, fictional interactive preview only on the public route.
// The browser gets no dashboard fixtures, authentication code or account data here.
export const dynamic = 'force-static'
export async function GET() {
  const html = await readFile(path.resolve(process.cwd(), '../design/source/home.html'), 'utf8')
  return new Response(html.replaceAll("'Login.html'", "'/login'"), {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  })
}
