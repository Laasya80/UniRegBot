import { NextRequest, NextResponse } from "next/server";

const BACKEND_BASE = process.env.FASTAPI_INTERNAL_URL || "http://127.0.0.1:8000";

async function proxyRequest(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  const targetUrl = new URL(`/api/${path.join("/")}`, BACKEND_BASE);
  targetUrl.search = req.nextUrl.search;

  const headers = new Headers();
  const forwardHeaders = ["authorization", "cookie", "content-type", "accept"];
  for (const name of forwardHeaders) {
    const val = req.headers.get(name);
    if (val) headers.set(name, val);
  }

  const hasBody = !["GET", "HEAD"].includes(req.method);
  const body = hasBody ? await req.arrayBuffer() : undefined;

  try {
    const upstream = await fetch(targetUrl.toString(), {
      method: req.method,
      headers,
      body,
      redirect: "manual",
    });

    const respHeaders = new Headers();
    const contentType = upstream.headers.get("content-type");
    if (contentType) respHeaders.set("content-type", contentType);
    const disposition = upstream.headers.get("content-disposition");
    if (disposition) respHeaders.set("content-disposition", disposition);
    const setCookie = upstream.headers.get("set-cookie");
    if (setCookie) respHeaders.set("set-cookie", setCookie);

    const payload = await upstream.arrayBuffer();
    return new NextResponse(payload, {
      status: upstream.status,
      headers: respHeaders,
    });
  } catch {
    return NextResponse.json(
      {
        detail:
          "UniRegBot API backend is unreachable at 127.0.0.1:8000. Please ensure the FastAPI server is running.",
      },
      { status: 502 }
    );
  }
}

export const GET = proxyRequest;
export const POST = proxyRequest;
export const PUT = proxyRequest;
export const PATCH = proxyRequest;
export const DELETE = proxyRequest;
