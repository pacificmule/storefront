import dns from 'node:dns/promises';
import { NextRequest, NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import { STUDIO_EMAIL } from '@/lib/site';

export const runtime = 'nodejs';

const WINDOW_MS = 10 * 60 * 1000;
const MAX_SENDS = 8;
const recentSends = new Map<string, number[]>();

function clientKey(req: NextRequest) {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || req.headers.get('x-real-ip') || 'local';
}

function isRateLimited(key: string) {
  const now = Date.now();
  const stamps = (recentSends.get(key) ?? []).filter((stamp) => now - stamp < WINDOW_MS);
  if (stamps.length >= MAX_SENDS) {
    recentSends.set(key, stamps);
    return true;
  }
  stamps.push(now);
  recentSends.set(key, stamps);
  return false;
}

function sameOrigin(req: NextRequest) {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.get('host');
  } catch {
    return false;
  }
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function oneLine(value: string) {
  return value.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  if (isRateLimited(clientKey(req))) {
    return NextResponse.json({ error: 'limited' }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid' }, { status: 400 });
  }

  const name = oneLine(typeof (body as { name?: unknown }).name === 'string' ? (body as { name: string }).name : '');
  const email = oneLine(typeof (body as { email?: unknown }).email === 'string' ? (body as { email: string }).email : '').toLowerCase();
  const messageRaw = typeof (body as { message?: unknown }).message === 'string' ? (body as { message: string }).message : '';
  const message = messageRaw.replace(/\r\n/g, '\n').trim().slice(0, 4000);

  if (!name || name.length > 80 || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) || email.length > 254) {
    return NextResponse.json({ error: 'invalid' }, { status: 400 });
  }

  const user = process.env.SMTP_USER?.trim() || STUDIO_EMAIL;
  const pass = process.env.SMTP_PASS?.trim();
  if (!pass) {
    console.error('Contact form: SMTP_PASS is not set');
    return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  }

  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(email);
  const safeMessage = escapeHtml(message || '—');

  const mail = {
    from: `"Pacific Mule" <${user}>`,
    to: STUDIO_EMAIL,
    replyTo: email,
    subject: `New project inquiry — ${name}`.slice(0, 180),
    text: `Name: ${name}\nEmail: ${email}\n\n${message || 'No message.'}`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#12213a">
        <p style="margin:0 0 8px;font-size:12px;letter-spacing:1.5px;color:#087ef9;font-weight:700">PACIFIC MULE</p>
        <h1 style="margin:0 0 18px;font-size:22px">New project inquiry</h1>
        <p style="margin:0 0 6px"><strong>Name</strong><br>${safeName}</p>
        <p style="margin:0 0 6px"><strong>Email</strong><br><a href="mailto:${safeEmail}">${safeEmail}</a></p>
        <p style="margin:16px 0 0"><strong>Message</strong></p>
        <p style="white-space:pre-wrap;line-height:1.5">${safeMessage}</p>
      </div>
    `,
  };

  let address: string;
  try {
    ({ address } = await dns.lookup('smtp.gmail.com', { family: 4 }));
  } catch (error) {
    console.error('Contact form DNS failed:', error);
    return NextResponse.json({ error: 'failed' }, { status: 500 });
  }

  const attempts = [
    { port: 465, secure: true },
    { port: 587, secure: false },
  ] as const;
  let lastError: unknown;
  for (const attempt of attempts) {
    try {
      const transporter = nodemailer.createTransport({
        host: address,
        port: attempt.port,
        secure: attempt.secure,
        servername: 'smtp.gmail.com',
        auth: { user, pass },
        connectionTimeout: 6_000,
        greetingTimeout: 6_000,
        socketTimeout: 15_000,
      });
      await transporter.sendMail(mail);
      return NextResponse.json({ ok: true });
    } catch (error) {
      lastError = error;
      if (!isUnreachable(error)) break;
    }
  }

  console.error('Contact form send failed:', lastError);
  return NextResponse.json({ error: 'failed' }, { status: 500 });
}

function isUnreachable(error: unknown) {
  if (!error || typeof error !== 'object' || !('code' in error)) return false;
  const code = String((error as { code?: unknown }).code);
  return ['ETIMEDOUT', 'EDNS', 'ECONNECTION', 'ESOCKET', 'ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH', 'ENOTFOUND', 'EAI_AGAIN', 'ETIMEOUT'].includes(code);
}
