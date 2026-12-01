"use client";

import { useId, type CSSProperties } from "react";
import styles from "@styles/VariantSwitch.module.scss";

export interface VariantOption {
  id: string;
  name: string;
}

interface VariantSwitchProps {
  /** Accessible name of the whole group ("Choose which app to show"). */
  label: string;
  options: readonly VariantOption[];
  /** The id of the selected option. */
  value: string;
  onChange: (id: string) => void;
}

/**
 * Segmented switch between the apps of one project (Magipass | Saideira). Native
 * radio buttons, so arrow keys, Tab and the screen reader's "2 of 2" come from the
 * browser; the thumb that slides under the labels is only decoration (`transform`
 * alone, like the language switch). Controlled: the owner decides what `value` is.
 *
 * Rendered more than once for the same project (the article and its case file), so
 * every instance gets its own radio group name.
 */
export default function VariantSwitch({ label, options, value, onChange }: VariantSwitchProps) {
  const group = useId();
  const index = Math.max(
    0,
    options.findIndex((option) => option.id === value),
  );
  const style = { "--count": options.length, "--i": index } as CSSProperties;

  return (
    <div role="radiogroup" aria-label={label} className={styles.root} style={style}>
      <span className={styles.thumb} aria-hidden="true" />
      {options.map((option) => (
        <label key={option.id} className={styles.option}>
          <input
            type="radio"
            name={group}
            value={option.id}
            checked={option.id === value}
            onChange={() => onChange(option.id)}
            className={styles.input}
          />
          <span className={styles.text}>{option.name}</span>
        </label>
      ))}
    </div>
  );
}
