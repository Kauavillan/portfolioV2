"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import Input from "./Input";
import type { EmailFormValues } from "@/validations/emailForm";
import styles from "@styles/EmailForm.module.scss";
import Button from "./Button";
import Loading from "./Loading";
import { useTranslations } from "next-intl";

/**
 * The validation (zod) is a separate chunk: the form sits far below the fold,
 * and zod alone was ~25 % of the initial JS. It is requested the first time a
 * field gets focus, so by the time someone submits it is already there.
 */
const loadValidation = () => import("@/validations/emailForm");

export default function EmailForm() {
  const t = useTranslations("EmailForm");
  const [status, setStatus] = useState<
    { type: "idle" } | { type: "success" } | { type: "error"; message: string }
  >({ type: "idle" });

  const statusTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Honeypot: real people never see this field, so never fill it in.
  const honeypotRef = useRef<HTMLInputElement>(null);

  const [blink, setBlink] = useState<"error" | "success" | undefined>();
  const blinkTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerBlink = useCallback((type: "error" | "success") => {
    if (blinkTimeoutRef.current) {
      clearTimeout(blinkTimeoutRef.current);
    }

    // Remove + re-add to replay animation even if already blinking
    setBlink(type);
    blinkTimeoutRef.current = setTimeout(() => {
      setBlink(type);
      blinkTimeoutRef.current = setTimeout(() => {
        setBlink(undefined);
      }, 650);
    }, 0);
  }, []);

  useEffect(() => {
    return () => {
      if (blinkTimeoutRef.current) {
        clearTimeout(blinkTimeoutRef.current);
      }
      if (statusTimeoutRef.current) {
        clearTimeout(statusTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (statusTimeoutRef.current) {
      clearTimeout(statusTimeoutRef.current);
      statusTimeoutRef.current = null;
    }

    if (status.type === "idle") return;

    statusTimeoutRef.current = setTimeout(() => {
      setStatus({ type: "idle" });
    }, 5000);

    return () => {
      if (statusTimeoutRef.current) {
        clearTimeout(statusTimeoutRef.current);
        statusTimeoutRef.current = null;
      }
    };
  }, [status]);

  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<EmailFormValues>({
    defaultValues: {
      subject: "",
      body: "",
      contactBackEmail: "",
    },
    resolver: async (values) => (await loadValidation()).validateEmailForm(values),
  });

  // `handleSubmit` is called inside the event handler (not during render), so
  // the callbacks below may reach `blinkTimeoutRef` through `triggerBlink`.
  const onSubmit = useCallback(
    (event?: React.BaseSyntheticEvent) =>
      handleSubmit(
        async (values) => {
          setStatus({ type: "idle" });

          const contactBackEmail = values.contactBackEmail?.trim() || undefined;

          const res = await fetch("/api/email", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              subject: values.subject,
              message: values.body,
              contactBackEmail,
              website: honeypotRef.current?.value ?? "",
            }),
          }).catch(() => null);

          if (!res || !res.ok) {
            // The server answers with generic English text; the message shown
            // here is picked by status code so it follows the site language.
            const message =
              res?.status === 429
                ? t("messages.rateLimited")
                : res?.status === 400
                ? t("messages.validationError")
                : t("messages.error");

            triggerBlink("error");
            setStatus({ type: "error", message });
            return;
          }

          setStatus({ type: "success" });
          reset();
          triggerBlink("success");
        },
        () => {
          // Validation errors (zod): RHF does not call the async handler
          triggerBlink("error");
          setStatus({
            type: "error",
            message: t("messages.validationError"),
          });
        }
      )(event),
    [handleSubmit, reset, t, triggerBlink]
  );
  return (
    <form
      onSubmit={onSubmit}
      onFocusCapture={() => void loadValidation()}
      className={`${styles.emailForm} ${
        blink === "error"
          ? styles.errorBlink
          : blink === "success"
          ? styles.successBlink
          : ""
      }`}
    >
      <div className={styles.inputs}>
        <Input
          control={control}
          name="subject"
          label={t("subject.label")}
          placeholder={t("subject.placeholder")}
          autoComplete="off"
        />

        <Input
          control={control}
          name="body"
          label={t("message.label")}
          placeholder={t("message.placeholder")}
          textarea
          rows={6}
        />

        <Input
          control={control}
          name="contactBackEmail"
          label={t("returnEmail.label")}
          placeholder={t("returnEmail.placeholder")}
          type="email"
          autoComplete="email"
        />
      </div>
      <div className={styles.trap} aria-hidden="true">
        <label>
          Website
          <input
            ref={honeypotRef}
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            defaultValue=""
          />
        </label>
      </div>
      <div className={styles.buttons}>
        {!isSubmitting ? (
          <Button type="submit" variant="solar" text={t("sendButton")} icon="send" />
        ) : (
          <Loading />
        )}
      </div>

      {/* The live region must exist before its text does, or it is not announced. */}
      <div role="status" aria-live="polite" className={styles.status}>
        {status.type === "success" ? (
          <p className={styles.successText}>{t("messages.success")}</p>
        ) : null}
        {status.type === "error" ? (
          <p className={styles.errorText}>{status.message}</p>
        ) : null}
      </div>
    </form>
  );
}
