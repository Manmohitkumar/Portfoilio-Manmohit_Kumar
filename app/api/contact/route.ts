import { NextResponse } from "next/server";
import nodemailer from "nodemailer";

type ContactPayload = {
  name?: unknown;
  email?: unknown;
  message?: unknown;
};

// Helper to safely convert unknown to string
function asString(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

// Strict email validation - RFC-compliant, disallows angle brackets and control chars
function isValidEmail(email: string): boolean {
  // Only allow alphanumeric, dots, underscores, percent, plus, hyphens in local/domain parts
  return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email);
}

// Remove unsafe characters including CR/LF and all ASCII control characters
function sanitize(input: string): string {
  // Remove control characters (U+0000-U+001F, U+007F) and dangerous chars like <>"
  return input.replace(/[\x00-\x1F\x7F<>\"']/g, "");
}

export const runtime = "nodejs";

export async function POST(req: Request) {
  let body: ContactPayload = {};
  try {
    body = (await req.json()) as ContactPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const name = sanitize(asString(body.name));
  const email = sanitize(asString(body.email)); // Sanitize email to prevent header injection
  const message = sanitize(asString(body.message));

  // Validation
  if (!name || !email || !message) {
    return NextResponse.json({ error: "Name, email, and message are required." }, { status: 400 });
  }
  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "Invalid email." }, { status: 400 });
  }
  if (message.length < 10) {
    return NextResponse.json({ error: "Message must be at least 10 characters." }, { status: 400 });
  }

  const toEmail = process.env.CONTACT_TO;
  const smtpHost = process.env.SMTP_HOST;
  const smtpPort = process.env.SMTP_PORT;
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;

  if (!smtpHost || !smtpPort || !smtpUser || !smtpPass || !toEmail) {
    return NextResponse.json(
      {
        error: "Email is not configured properly.",
        code: "SMTP_NOT_CONFIGURED",
      },
      { status: 500 }
    );
  }

  try {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: Number(smtpPort),
      secure: Number(smtpPort) === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    await transporter.sendMail({
      from: `Portfolio Contact <${smtpUser}>`,
      to: toEmail,
      replyTo: `${name} <${email}>`,
      subject: `Portfolio inquiry from ${name}`,
      text: `Name: ${name}\nEmail: ${email}\n\n${message}`,
    });

    return NextResponse.json({ ok: true, message: "Message sent successfully!" });
  } catch (err) {
    console.error("[Contact API] SMTP error:", err);
    return NextResponse.json(
      { error: "Failed to send email.", code: "EMAIL_DELIVERY_FAILED" },
      { status: 502 }
    );
  }
}