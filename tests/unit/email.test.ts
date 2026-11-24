import { describe, expect, it } from "vitest";
import { buildContactEmail, escapeHtml, sanitizeHeader } from "@lib/email";

describe("escapeHtml", () => {
  it("neutralises markup", () => {
    expect(escapeHtml(`<script>alert("x")</script>`)).toBe(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;"
    );
    expect(escapeHtml(`<img src=x onerror='a&b'>`)).toBe(
      "&lt;img src=x onerror=&#39;a&amp;b&#39;&gt;"
    );
  });
});

describe("sanitizeHeader", () => {
  it("removes line breaks so no header can be injected", () => {
    const out = sanitizeHeader("Hi\r\nBcc: x@y.z");
    expect(out).not.toMatch(/[\r\n]/);
    expect(out).toBe("Hi Bcc: x@y.z");
  });
  it("also removes other control and Unicode line separators", () => {
    expect(sanitizeHeader("a\u0000b c\u007fd")).toBe("a b c d");
  });
});

describe("buildContactEmail", () => {
  const evil = `<script>alert(1)</script><img src=x onerror=alert(2)>`;

  it("renders hostile content as inert text in the HTML body", () => {
    const mail = buildContactEmail({
      subject: "s",
      message: evil,
      contactBackEmail: `a"><script>x</script>@b.co`,
    });
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).not.toContain("<img");
    expect(mail.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  it("keeps the plain-text part verbatim (it is never interpreted)", () => {
    const mail = buildContactEmail({ subject: "s", message: evil });
    expect(mail.text).toContain(evil);
  });

  it("strips CR/LF from subject and reply-to", () => {
    const mail = buildContactEmail({
      subject: "Hello\r\nBcc: victim@example.com",
      message: "m",
      contactBackEmail: "me@example.com\r\nBcc: x@y.z",
    });
    expect(mail.subject).not.toMatch(/[\r\n]/);
    expect(mail.replyTo).not.toMatch(/[\r\n]/);
  });

  it("omits reply-to when none was given", () => {
    const mail = buildContactEmail({ subject: "s", message: "m" });
    expect(mail.replyTo).toBeUndefined();
    expect(mail.text).toContain("Sem email para resposta.");
  });
});
