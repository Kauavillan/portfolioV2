"use client";

import { useState, type ReactNode } from "react";
import { ATTR, attr } from "@lib/contract";
import { useUiStore } from "@stores/useUiStore";
import VariantSwitch, { type VariantOption } from "./VariantSwitch";
import styles from "@styles/AppPanels.module.scss";

interface AppPanelsProps {
  projectId: string;
  /** Accessible name of the switch. */
  label: string;
  /** The project's apps in switch order; the first is the project itself. */
  apps: readonly VariantOption[];
  /**
   * One server-rendered block per app id. All of them are in the HTML (the text of
   * every app stays indexable and readable without scripts); the switch only decides
   * which one is shown.
   */
  panels: Readonly<Record<string, ReactNode>>;
}

/**
 * The part of a project's article that changes with its switch: the switch itself
 * and one panel per app. The choice lives in `useUiStore.variants`, shared with the
 * case file and the 3D object, so a click on the 3D card or on the case file's own
 * switch is reflected here too.
 */
export default function AppPanels({ projectId, label, apps, panels }: AppPanelsProps) {
  const selected = useUiStore((state) => state.variants[projectId]) ?? apps[0].id;
  const setVariant = useUiStore((state) => state.setVariant);

  // Fade the new panel in, but only once the visitor has changed it: on load the
  // reveal-on-scroll owns the entrance. (Derived during render, the React way to
  // react to a changed value without an effect.)
  const [seen, setSeen] = useState(selected);
  const [changed, setChanged] = useState(false);
  if (seen !== selected) {
    setSeen(selected);
    setChanged(true);
  }

  return (
    <>
      <div className={styles.switch} {...attr(ATTR.reveal)}>
        <VariantSwitch
          label={label}
          options={apps}
          value={selected}
          onChange={(id) => setVariant(projectId, id)}
        />
      </div>
      {apps.map((app) => (
        <div
          key={app.id}
          hidden={app.id !== selected}
          className={changed ? styles.swap : undefined}
        >
          {panels[app.id]}
        </div>
      ))}
    </>
  );
}
