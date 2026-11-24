import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// Mocked transport: nothing here ever reaches an SMTP server.
const sendMail = vi.fn().mockResolvedValue({ messageId: "secret-smtp-data" });
vi.mock("nodemailer", () => ({
  default: { createTransport: vi.fn(() => ({ sendMail })) },
}));

const ENV = {
  EMAIL_ADDRESS_RECEIVER: "to@example.com",
  EMAIL_ADDRESS_SENDER: "from@example.com",
  SMTP_HOST: "smtp.example.com",
  SMTP_PORT: "587",
  GMAIL_APP_PASSWORD: "not-a-real-password",
};

type RouteModule = typeof import("@/app/api/email/route");

/** Fresh module = fresh in-memory rate limiter for every test. */
async function loadRoute(): Promise<RouteModule["POST"]> {
  vi.resetModules();
  return (await import("@/app/api/email/route")).POST;
}

let ipCounter = 0;
function post(body: unknown, ip = `203.0.113.${++ipCounter}`) {
  return new NextRequest("http://localhost/api/email", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const valid = { subject: "Hello", message: "Nice site", contactBackEmail: "me@example.com" };

beforeEach(() => {
  sendMail.mockClear();
  for (const [k, v] of Object.entries(ENV)) vi.stubEnv(k, v);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/email", () => {
  it("sends the message and answers with `{ success: true }` only", async () => {
    const POST = await loadRoute();
    const res = await POST(post(valid));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(sendMail).toHaveBeenCalledOnce();
    expect(sendMail.mock.calls[0][0]).toMatchObject({
      to: ENV.EMAIL_ADDRESS_RECEIVER,
      from: ENV.EMAIL_ADDRESS_SENDER,
      replyTo: "me@example.com",
    });
  });

  it("delivers hostile markup as inert text", async () => {
    const POST = await loadRoute();
    await POST(post({ ...valid, message: `<script>alert(1)</script><img src=x onerror=alert(2)>` }));
    const { html, text } = sendMail.mock.calls[0][0];
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(text).toContain("<script>alert(1)</script>");
  });

  it("does not let a subject inject headers", async () => {
    const POST = await loadRoute();
    await POST(post({ ...valid, subject: "Hi\r\nBcc: x@y.z" }));
    expect(sendMail.mock.calls[0][0].subject).not.toMatch(/[\r\n]/);
  });

  it.each([
    ["no subject", { message: "m" }],
    ["no message", { subject: "s" }],
    ["blank fields", { subject: "  ", message: "  " }],
    ["a subject over the limit", { subject: "x".repeat(121), message: "m" }],
    ["a message over the limit", { subject: "s", message: "x".repeat(4001) }],
    ["an invalid reply e-mail", { subject: "s", message: "m", contactBackEmail: "nope" }],
  ])("answers 400 to %s", async (_label, body) => {
    const POST = await loadRoute();
    const res = await POST(post(body));
    expect(res.status).toBe(400);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("answers 400 to a body that is not JSON or is huge", async () => {
    const POST = await loadRoute();
    expect((await POST(post("{nope"))).status).toBe(400);
    expect((await POST(post("x".repeat(20_000)))).status).toBe(400);
  });

  it("accepts a message exactly at the limits", async () => {
    const POST = await loadRoute();
    const res = await POST(post({ subject: "s".repeat(120), message: "m".repeat(4000) }));
    expect(res.status).toBe(200);
  });

  it("pretends success but sends nothing when the honeypot is filled", async () => {
    const POST = await loadRoute();
    const res = await POST(post({ ...valid, website: "http://spam.example" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("rate-limits the 4th request from the same IP, not other IPs", async () => {
    const POST = await loadRoute();
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) statuses.push((await POST(post(valid, "198.51.100.7"))).status);
    expect(statuses).toEqual([200, 200, 200, 429]);
    expect((await POST(post(valid, "198.51.100.8"))).status).toBe(200);
    expect(sendMail).toHaveBeenCalledTimes(4);
  });

  it("sets Retry-After on 429", async () => {
    const POST = await loadRoute();
    for (let i = 0; i < 3; i++) await POST(post(valid, "198.51.100.9"));
    const res = await POST(post(valid, "198.51.100.9"));
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("hides configuration problems from the client", async () => {
    vi.stubEnv("SMTP_HOST", "");
    const POST = await loadRoute();
    const res = await POST(post(valid));
    expect(res.status).toBe(500);
    const body = JSON.stringify(await res.json());
    expect(body).not.toMatch(/SMTP|HOST|configured/i);
    expect(console.error).toHaveBeenCalled();
  });

  it("answers a generic 500 when the transport fails", async () => {
    sendMail.mockRejectedValueOnce(new Error("535 auth failed for user@secret"));
    const POST = await loadRoute();
    const res = await POST(post(valid));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toMatch(/535|secret/);
  });
});
