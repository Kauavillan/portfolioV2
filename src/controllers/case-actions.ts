import { CASE_HASH_PREFIX } from "@lib/contract";
import { findCaseTarget } from "@data/index";
import { useUiStore } from "@stores/useUiStore";

/**
 * Opens a case file (the `<dialog>` reacts to the store) and writes the
 * shareable `#case-<id>` hash. `replaceState` adds no history entry.
 * Shared by the "Open case" buttons, the deep link and the 3D picking.
 *
 * `id` is an app id: a project's own or, for a project that groups several apps,
 * one of its variants' (`#case-saideira`). The project's switch is set to that
 * app first, so the dialog opens on it. Unknown ids are ignored.
 */
export function openCaseFile(id: string, opener?: HTMLElement | null): void {
  const target = findCaseTarget(id);
  if (!target) return;
  const ui = useUiStore.getState();
  ui.setVariant(target.projectId, target.appId);
  ui.openCase(target.projectId, opener ?? null);
  const hash = `${CASE_HASH_PREFIX}${target.appId}`;
  if (window.location.hash !== hash) history.replaceState(null, "", hash);
}
