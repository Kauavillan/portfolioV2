"use client";

import { useEffect, useRef, type MouseEvent } from "react";
import { useTranslations } from "next-intl";
import { ATTR, CASE_HASH_PREFIX, attr, caseTitleId, sel } from "@lib/contract";
import { getProjectApps, type FeaturedProject } from "@data/index";
import { IconsProvider } from "@/providers";
import VariantSwitch from "@components/items/VariantSwitch";
import { useUiStore } from "@stores/useUiStore";
import styles from "@styles/Case.module.scss";
import CaseApp from "./CaseApp";

interface CaseDialogProps {
  project: FeaturedProject;
  isOpen: boolean;
}

/**
 * Native modal: Esc, focus trap, `aria-modal` and the backdrop come for free.
 * A project that groups several apps (Magipass + Saideira) gets a switch in the
 * header; every app's case file is in the markup and only the selected one shows.
 */
export default function CaseDialog({ project, isOpen }: CaseDialogProps) {
  const t = useTranslations("Case");
  const tw = useTranslations("Work");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { id } = project;
  const apps = getProjectApps(project);
  const selected = useUiStore((state) => state.variants[id]) ?? id;
  const setVariant = useUiStore((state) => state.setVariant);

  // Store → dialog.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) {
      dialog.showModal();
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Dialog → store. Fires for Esc, the Close button and the backdrop.
  const handleClose = () => {
    // Only release the page if THIS case is still the open one: when switching
    // directly A → B, A's (async) close event must not close B.
    if (useUiStore.getState().caseOpen === id) useUiStore.getState().closeCase();

    if (window.location.hash.startsWith(CASE_HASH_PREFIX)) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    const { caseOpener: opener, variants, caseOpen } = useUiStore.getState();
    // The visitor may have switched apps while the case was open, which hides the
    // button that opened it: focus goes to the open-case button of the app now shown.
    const target =
      opener && !opener.closest("[hidden]")
        ? opener
        : document.querySelector<HTMLElement>(sel(ATTR.openCase, variants[id] ?? id));
    if (target?.isConnected && caseOpen === null) target.focus();
  };

  // Clicks on the backdrop target the <dialog> itself (it has no padding).
  const handleBackdrop = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) event.currentTarget.close();
  };

  const handleSelect = (appId: string) => {
    setVariant(id, appId);
    // The shareable link follows the app being read, and the new one starts at its top.
    if (isOpen) history.replaceState(null, "", `${CASE_HASH_PREFIX}${appId}`);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  };

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={caseTitleId(selected)}
      onClose={handleClose}
      onClick={handleBackdrop}
      {...attr(ATTR.case, id)}
    >
      <div className={styles.panel}>
        <header className={styles.head}>
          <p className="label">{tw(`types.${project.type}`)}</p>
          <button
            type="button"
            className={styles.close}
            aria-label={t("ui.close")}
            onClick={() => dialogRef.current?.close()}
            {...attr(ATTR.caseClose)}
          >
            <IconsProvider name="close" width={18} height={18} />
          </button>
        </header>

        {apps.length > 1 ? (
          <div className={styles.switch}>
            <VariantSwitch
              label={tw("variants.label")}
              options={apps.map(({ id: appId, name }) => ({ id: appId, name }))}
              value={selected}
              onChange={handleSelect}
            />
          </div>
        ) : null}

        {/* Focusable on purpose: a case file with no link in it (Saideira has none yet) would
            otherwise have nothing a keyboard user can focus to scroll it (axe: scrollable-region-focusable). */}
        <div
          ref={scrollRef}
          className={styles.scroll}
          role="region"
          aria-labelledby={caseTitleId(selected)}
          tabIndex={0}
          {...attr(ATTR.lenisPrevent)}
        >
          {apps.map((app) => (
            <div key={app.id} hidden={app.id !== selected}>
              <CaseApp app={app} />
            </div>
          ))}
        </div>
      </div>
    </dialog>
  );
}
