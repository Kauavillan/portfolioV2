// Pure helpers for the contact e-mail (no I/O): unit-tested, used by
// `app/api/email/route.ts`. Everything that came from the visitor is treated as
// text: header values lose their line breaks and the HTML body is escaped.

const HTML_ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ENTITIES[char]);
}

// Control characters (C0 + DEL) and the Unicode line/paragraph separators.
// Built from escapes so no invisible character lives in the source.
const HEADER_UNSAFE = new RegExp(
  "[\\u0000-\\u001f\\u007f\\u2028\\u2029]+",
  "g"
);

/**
 * A header value (subject, reply-to) must stay on one line: a CR/LF would let
 * the visitor append headers (`Bcc:`…). Also drops other control characters.
 */
export function sanitizeHeader(value: string): string {
  return value.replace(HEADER_UNSAFE, " ").replace(/\s{2,}/g, " ").trim();
}

export interface ContactEmailInput {
  subject: string;
  message: string;
  contactBackEmail?: string;
}

export interface ContactEmail {
  subject: string;
  replyTo?: string;
  text: string;
  html: string;
}

export function buildContactEmail(input: ContactEmailInput): ContactEmail {
  const subject = sanitizeHeader(input.subject);
  const replyTo = input.contactBackEmail
    ? sanitizeHeader(input.contactBackEmail)
    : undefined;

  const text = [
    "Nova mensagem do portfólio",
    "",
    replyTo ? `Email para resposta: ${replyTo}` : "Sem email para resposta.",
    "",
    input.message,
  ].join("\n");

  const replyBlock = replyTo
    ? `<p style="margin:0 0 16px"><strong>Email para resposta:</strong> <a href="mailto:${escapeHtml(
        replyTo
      )}">${escapeHtml(replyTo)}</a></p>`
    : "";

  const html = `<!DOCTYPE html>
<html>
  <head><meta charset="utf-8"></head>
  <body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;line-height:1.6;color:#333;max-width:600px;margin:0 auto;padding:20px">
    <h1 style="margin:0 0 20px;color:#4F46E5;font-size:22px;border-bottom:3px solid #4F46E5;padding-bottom:12px">Nova mensagem do portfólio</h1>
    ${replyBlock}
    <div style="background:#F9FAFB;padding:16px 20px;border-radius:6px;white-space:pre-wrap;word-wrap:break-word">${escapeHtml(
      input.message
    )}</div>
    <p style="margin-top:24px;font-size:12px;color:#6B7280;text-align:center">Enviado pelo formulário de contato do portfólio</p>
  </body>
</html>`;

  return { subject, replyTo, text, html };
}
