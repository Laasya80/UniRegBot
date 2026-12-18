import { NextRequest, NextResponse } from "next/server";
import { handleFallbackApi } from "@/lib/serverless-fallback";

const CONFIGURED_BACKEND = process.env.FASTAPI_INTERNAL_URL;

async function proxyRequest(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;

  // On Netlify without a configured FASTAPI_INTERNAL_URL, serve the standalone runtime directly
  if (!CONFIGURED_BACKEND && process.env.NETLIFY === "true") {
    return handleFallbackApi(req, path);
  }

  const backendBase = CONFIGURED_BACKEND || "http://127.0.0.1:8000";
  const targetUrl = new URL(`/api/${path.join("/")}`, backendBase);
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
    if (!CONFIGURED_BACKEND) {
      return handleFallbackApi(req, path);
    }
    return NextResponse.json(
      {
        detail:
          "UniRegBot API backend is unreachable. Please verify FASTAPI_INTERNAL_URL.",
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
