// Typed, NON-translatable content model (see `.claude/docs/CONTENT.md` §3).
// Translatable text lives in `src/i18n/locales/*.json`, keyed by `id`.
//
// Keep this file (and projects/skills/milestones/world) free of runtime imports:
// `scripts/check-i18n.mjs` loads them directly with Node's type stripping.

import type { SectionId } from "../lib/contract";

/** The six sectors of the page / world. Same keys as the navigable sections. */
export type SectorKey = SectionId;

/** One procedural 3D object per featured project (built in T21). */
export type ArtifactKind =
  | "phone-pass"
  | "qr-lattice"
  | "tile-grid"
  | "neural-graph"
  | "ecosystem-map";

/** `shipped` = used in a published project above · `stated` = known, no project yet. */
export type Evidence = "shipped" | "stated";

export type ProjectType = "professional" | "personal";

/**
 * An image optimized by `scripts/optimize-images.mjs`: files
 * `<src>-<width>.avif` and `<src>-<width>.webp` exist for every entry of `widths`.
 */
export interface OptimizedImage {
  /** Path under /public, without width suffix or extension. */
  src: string;
  /** Size of the widest variant (the aspect ratio is the same for all). */
  width: number;
  height: number;
  /** Generated widths in px, ascending. */
  widths: readonly number[];
  /** Optional 3D texture path under /public (≤ 1024 px). */
  texture?: string;
}

export type ProjectImage = OptimizedImage;

export interface ProjectLinks {
  website?: string;
  github?: string;
  appStore?: string;
  playStore?: string;
}

interface ProjectBase {
  /** Stable kebab-case slug, no accents. Used in anchors (`#case-<id>`, `project:<id>`). */
  id: string;
  /** Display name (not translated). */
  name: string;
  type: ProjectType;
  /** Technology chips, not translated. 7 at most. */
  stack: readonly string[];
  links: ProjectLinks;
  image?: ProjectImage;
}

/**
 * A second app presented INSIDE a featured project, for two products that are
 * too alike to spend two featured slots on. It shares the project's article,
 * case file and 3D object, and a switch picks which app is shown. The project
 * itself is always the first option; variants follow in switch order.
 *
 * Its texts live in i18n under its own `id` (`Work.projects.<id>`, `Case.<id>`),
 * exactly like a project's. `type` is inherited from the project.
 */
export interface ProjectVariant {
  /** Kebab-case slug, unique across ALL project and variant ids. Also its `#case-<id>` deep link. */
  id: string;
  name: string;
  /** Technology chips, not translated. 1 to 7. */
  stack: readonly string[];
  /** May be empty: an app that is not published yet has nowhere to link to. */
  links: ProjectLinks;
  image?: ProjectImage;
  /** Tints the sky and the 3D object while this app is selected. */
  mood: readonly [string, string];
}

/** Gets an article in Work, a case file and a 3D artifact. */
export interface FeaturedProject extends ProjectBase {
  featured: true;
  artifact: ArtifactKind;
  /** Two hex colors that tint the sky while the project is in focus. */
  mood: readonly [string, string];
  /** Further apps shown under the same article and case file, behind a switch. */
  variants?: readonly ProjectVariant[];
}

/**
 * One option of a project's switch: the project itself (`id` = the project id)
 * or one of its variants. The uniform shape the UI and the world read.
 */
export interface ProjectApp {
  id: string;
  name: string;
  stack: readonly string[];
  links: ProjectLinks;
  image?: ProjectImage;
  mood: readonly [string, string];
}

/** Only listed in the "also in the archive" block. */
export interface ArchiveProject extends ProjectBase {
  featured: false;
}

export type Project = FeaturedProject | ArchiveProject;

export interface Skill {
  /** Canonical (untranslated) name. */
  name: string;
  evidence: Evidence;
}

export interface SkillGroup {
  id: string;
  skills: readonly Skill[];
}

export interface Milestone {
  id: string;
  /** `YYYY-MM`, or `YYYY` when the month is unknown. Formatted per locale at render time (`lib/milestone-date`). Texts live in i18n. */
  date: string;
}

/** A variant as the 3D world sees it (see `ProjectVariant`). */
export interface WorldVariant {
  id: string;
  mood: readonly [string, string];
  image?: string;
}

/** What the 3D world receives: structure only, never translatable text. */
export interface WorldProject {
  id: string;
  artifact: ArtifactKind;
  mood: readonly [string, string];
  image?: string;
  /** Only present on projects that group more than one app. */
  variants?: WorldVariant[];
}

export interface WorldData {
  projects: WorldProject[];
  skillGroups: { id: string; skills: { name: string; evidence: Evidence }[] }[];
  milestoneCount: number;
}
