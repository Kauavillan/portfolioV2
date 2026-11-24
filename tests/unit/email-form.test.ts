import { describe, expect, it } from "vitest";
import { EMAIL_LIMITS, parseEmailRequest, validateEmailForm } from "@/validations/emailForm";

/** The resolver's error map: field → { message: <i18n key> }. */
const issues = (values: unknown) =>
  validateEmailForm(values).errors as Record<string, { message: string }>;

describe("validateEmailForm (the form's resolver)", () => {
  const ok = { subject: "Hi", body: "Hello there", contactBackEmail: "me@example.com" };

  it("accepts a valid form and trims the text", () => {
    const { values, errors } = validateEmailForm({ ...ok, subject: "  Hi  ", body: " Hello " });
    expect(errors).toEqual({});
    expect(values).toEqual({ subject: "Hi", body: "Hello", contactBackEmail: "me@example.com" });
  });

  it("makes the return e-mail optional: blank becomes undefined", () => {
    expect(validateEmailForm({ ...ok, contactBackEmail: "   " }).values).toMatchObject({ contactBackEmail: undefined });
    expect(validateEmailForm({ subject: "Hi", body: "x", contactBackEmail: "" }).errors).toEqual({});
  });

  it("reports i18n keys per field", () => {
    const errors = issues({ subject: "  ", body: "", contactBackEmail: "nope" });
    expect(errors.subject.message).toBe("subjectRequired");
    expect(errors.body.message).toBe("messageRequired");
    expect(errors.contactBackEmail.message).toBe("returnEmailInvalid");
  });

  it("enforces the shared length limits", () => {
    expect(issues({ ...ok, subject: "s".repeat(EMAIL_LIMITS.subject + 1) }).subject.message).toBe("subjectTooLong");
    expect(issues({ ...ok, body: "m".repeat(EMAIL_LIMITS.message + 1) }).body.message).toBe("messageTooLong");
    expect(validateEmailForm({ ...ok, subject: "s".repeat(EMAIL_LIMITS.subject) }).errors).toEqual({});
  });
});

describe("parseEmailRequest (the route's contract)", () => {
  it("accepts the form's payload", () => {
    expect(parseEmailRequest({ subject: "a", message: "b" })).toEqual({ subject: "a", message: "b" });
    expect(parseEmailRequest({ subject: "a", message: "b", contactBackEmail: "x@y.co", website: "" })).toMatchObject({
      contactBackEmail: "x@y.co",
    });
  });
  it("rejects anything else with null", () => {
    for (const bad of [null, undefined, "x", 1, [], {}, { subject: "a" }, { message: "b" }, { subject: 1, message: 2 }]) {
      expect(parseEmailRequest(bad)).toBeNull();
    }
  });
});
