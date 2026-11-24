// `zod/mini` (tree-shakable, functional API) instead of the classic `zod`: this
// file ships in the contact form's client bundle, and the classic build alone was
// ~240 KB of the initial JS (T34). The server route imports the same schemas, so
// client and server can never disagree.
//
// Named imports, not `import * as z`: the namespace import defeats tree-shaking
// and drags in all ~50 locale bundles of zod (measured: 230 KB of the initial JS).
import {
  email,
  maxLength,
  minLength,
  object,
  optional,
  pipe,
  refine,
  safeParse,
  string,
  transform,
  trim,
  type infer as Infer,
} from "zod/mini";

/** Shared by the form (client) and `/api/email` (server): one source of truth. */
export const EMAIL_LIMITS = {
  subject: 120,
  message: 4000,
  /** RFC 5321 maximum for an address. */
  email: 254,
} as const;

// Error messages are keys of the `Validations` namespace (translated by the form).
export const emailSubjectSchema = string()
  .check(trim(), minLength(1, "subjectRequired"), maxLength(EMAIL_LIMITS.subject, "subjectTooLong"));

export const emailBodySchema = string()
  .check(trim(), minLength(1, "messageRequired"), maxLength(EMAIL_LIMITS.message, "messageTooLong"));

// Optional field: allows an empty string and yields `undefined` after the transform.
export const contactBackEmailSchema = pipe(
    string().check(trim(), maxLength(EMAIL_LIMITS.email, "returnEmailInvalid")),
    transform((value) => (value.length ? value : undefined))
  )
  .check(
    refine((value) => !value || safeParse(email(), value).success, {
      message: "returnEmailInvalid",
    })
  );

export const emailFormSchema = object({
  subject: emailSubjectSchema,
  body: emailBodySchema,
  contactBackEmail: contactBackEmailSchema,
});

export type EmailFormValues = Infer<typeof emailFormSchema>;

/**
 * What the form posts to `/api/email`. `website` is the honeypot: a hidden
 * field real people never fill in (see `EmailForm`); it is not validated here
 * because the route short-circuits on it before parsing.
 */
export const emailRequestSchema = object({
  subject: emailSubjectSchema,
  message: emailBodySchema,
  contactBackEmail: optional(contactBackEmailSchema),
});

export type EmailRequest = Infer<typeof emailRequestSchema>;

/** `parse` for the route: the data, or `null` when anything is off. */
export function parseEmailRequest(payload: unknown): EmailRequest | null {
  const result = safeParse(emailRequestSchema, payload);
  return result.success ? result.data : null;
}

/** First issue message per field path, for react-hook-form. */
export function validateEmailForm(values: unknown) {
  const result = safeParse(emailFormSchema, values);
  if (result.success) return { values: result.data, errors: {} };

  const errors: Record<string, { type: string; message: string }> = {};
  for (const issue of result.error.issues) {
    const path = issue.path.join(".");
    if (!path || errors[path]) continue;
    errors[path] = { type: issue.code, message: issue.message };
  }
  return { values: {}, errors };
}
