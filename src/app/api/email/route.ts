import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { buildContactEmail } from "@lib/email";
import { createRateLimiter } from "@lib/rate-limit";
import { parseEmailRequest } from "@/validations/emailForm";

// Responses carry no detail on purpose: the client maps the status code to a
// translated message (400 → check the fields, 429 → wait, anything else → retry).

const REQUIRED_ENV = [
  "EMAIL_ADDRESS_RECEIVER",
  "EMAIL_ADDRESS_SENDER",
  "SMTP_HOST",
  "SMTP_PORT",
  "GMAIL_APP_PASSWORD",
] as const;

/** 3 messages per IP every 10 minutes (per server instance, see rate-limit.ts). */
const limiter = createRateLimiter({ limit: 3, windowMs: 10 * 60 * 1000 });

/** The largest legitimate body is ~4.4 KB of JSON; anything bigger is abuse. */
const MAX_BODY_CHARS = 16_000;

function clientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || req.headers.get("x-real-ip") || "unknown";
}

const fail = (status: number, error: string) =>
  NextResponse.json({ error }, { status });

export async function POST(req: NextRequest) {
  const missing = REQUIRED_ENV.filter((name) => !process.env[name]);
  const port = Number(process.env.SMTP_PORT);
  if (missing.length > 0 || !Number.isInteger(port) || port <= 0) {
    // Server-side only: names of the variables, never their values.
    console.error(
      "Contact API misconfigured:",
      missing.length > 0 ? `missing ${missing.join(", ")}` : "SMTP_PORT is not a port number"
    );
    return fail(500, "Failed to send email");
  }

  const { ok, retryAfterSec } = limiter.hit(clientIp(req));
  if (!ok) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": String(retryAfterSec) } }
    );
  }

  let payload: unknown;
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY_CHARS) return fail(400, "Invalid request");
    payload = JSON.parse(raw);
  } catch {
    return fail(400, "Invalid request");
  }

  // Honeypot: a filled hidden field means a bot. Answer as if it worked so it
  // learns nothing, and send nothing.
  const honeypot = (payload as { website?: unknown } | null)?.website;
  if (typeof honeypot === "string" && honeypot.trim() !== "") {
    return NextResponse.json({ success: true }, { status: 200 });
  }

  const request = parseEmailRequest(payload);
  if (!request) return fail(400, "Invalid request");

  const email = buildContactEmail(request);

  try {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: {
        user: process.env.EMAIL_ADDRESS_SENDER,
        pass: process.env.GMAIL_APP_PASSWORD,
      },
    });

    await transporter.sendMail({
      from: process.env.EMAIL_ADDRESS_SENDER,
      to: process.env.EMAIL_ADDRESS_RECEIVER,
      subject: email.subject,
      text: email.text,
      html: email.html,
      replyTo: email.replyTo,
    });

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error("Email sending error:", error);
    return fail(500, "Failed to send email");
  }
}
