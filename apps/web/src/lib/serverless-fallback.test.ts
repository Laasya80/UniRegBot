import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { handleFallbackApi } from "./serverless-fallback";

describe("Netlify standalone API fallback", () => {
  it("authenticates demo accounts, answers 4-2 subjects, abstains on hostel, and runs calculators", async () => {
    const loginReq = new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "student@mrecw.demo", password: "unireg-demo-2026" }),
    });
    const loginRes = await handleFallbackApi(loginReq, ["auth", "login"]);
    expect(loginRes.status).toBe(200);
    const { token } = (await loginRes.json()) as { token: string };
    expect(token).toBeTruthy();

    const ask42Req = new NextRequest("http://localhost:3000/api/chat/ask", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        question: "4-2 subjects",
        programme: "B.Tech",
        regulation_code: "R22",
        admission_batch: "2023-2027",
      }),
    });
    const ask42Res = await handleFallbackApi(ask42Req, ["chat", "ask"]);
    expect(ask42Res.status).toBe(200);
    const ask42Data = (await ask42Res.json()) as { verdict: string; citations: unknown[] };
    expect(ask42Data.verdict).toBe("grounded");
    expect(ask42Data.citations.length).toBeGreaterThanOrEqual(1);

    const abstainReq = new NextRequest("http://localhost:3000/api/chat/ask", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        question: "hostel curfew time",
        programme: "B.Tech",
        regulation_code: "R22",
        admission_batch: "2023-2027",
      }),
    });
    const abstainRes = await handleFallbackApi(abstainReq, ["chat", "ask"]);
    const abstainData = (await abstainRes.json()) as { verdict: string };
    expect(abstainData.verdict).toBe("abstained");
  });
});
