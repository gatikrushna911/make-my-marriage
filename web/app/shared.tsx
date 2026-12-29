import { icon } from "./icons";
export function Icon({ name }: { name: string }) {
  return <span aria-hidden dangerouslySetInnerHTML={{ __html: icon(name) }} />;
}
export function Brand() {
  return (
    <a className="brand" href="/">
      <img src="/assets/mark.svg" alt="" />
      Make My Marriage
    </a>
  );
}
export async function api<T = unknown>(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
  invitation?: string,
): Promise<T> {
  const r = await fetch("/api/v1/" + path, {
    method,
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      ...(invitation ? { "X-Invitation": invitation } : {}),
    },
    credentials: invitation ? "omit" : "same-origin",
    body: JSON.stringify(body),
  });
  if (r.status === 401) location.replace("/login");
  if (!r.ok)
    throw Object.assign(
      new Error(
        (await r.json().catch(() => null))?.detail ||
          "Service unavailable. Try again.",
      ),
      { status: r.status },
    );
  return r.json();
}
