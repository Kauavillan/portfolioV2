import { MILESTONES } from "./milestones";
import { PROJECT_IMAGES } from "./project-images";
import { PROJECTS } from "./projects";
import { SKILL_GROUPS } from "./skills";
import type {
  ArchiveProject,
  FeaturedProject,
  Project,
  ProjectApp,
  WorldData,
} from "./types";

export { MILESTONES } from "./milestones";
export { AVATAR_IMAGE, PROJECT_IMAGES } from "./project-images";
export { PROJECTS } from "./projects";
export { SKILL_GROUPS } from "./skills";
export { ARTIFACT_KINDS, SECTOR_MOODS, SECTOR_ORDER } from "./world";
export type * from "./types";

const isFeatured = (p: Project): p is FeaturedProject => p.featured;
const isArchive = (p: Project): p is ArchiveProject => !p.featured;

/** Attaches the generated image (if the entry has one) to its content entry. */
function withImage<T extends { id: string }>(entry: T): T {
  const image = PROJECT_IMAGES[entry.id];
  return image ? { ...entry, image } : entry;
}

/** A featured project with the images of its variants attached too. */
function withImages(project: FeaturedProject): FeaturedProject {
  const withOwn = withImage(project);
  return withOwn.variants
    ? { ...withOwn, variants: withOwn.variants.map(withImage) }
    : withOwn;
}

/** Projects that get an article, a case file and a 3D artifact, in page order. */
export function getFeaturedProjects(): FeaturedProject[] {
  return PROJECTS.filter(isFeatured).map(withImages);
}

/**
 * The options of a project's switch: the project itself first, then its
 * variants. A project without variants has exactly one (itself).
 */
export function getProjectApps(project: FeaturedProject): readonly ProjectApp[] {
  const { id, name, stack, links, image, mood } = project;
  return [{ id, name, stack, links, image, mood }, ...(project.variants ?? [])];
}

/**
 * Resolves an id that names a case file: a project's own id or one of its
 * variants' (`#case-saideira`). `appId` is the app to show, `projectId` the
 * project whose `<dialog>` holds it. `undefined` for anything else.
 */
export function findCaseTarget(id: string): { projectId: string; appId: string } | undefined {
  for (const project of getFeaturedProjects()) {
    if (getProjectApps(project).some((app) => app.id === id)) {
      return { projectId: project.id, appId: id };
    }
  }
  return undefined;
}

/** Smaller projects listed under "also in the archive". */
export function getArchiveProjects(): ArchiveProject[] {
  return PROJECTS.filter(isArchive).map(withImage);
}

export function getProject(id: string): Project | undefined {
  const project = PROJECTS.find((p) => p.id === id);
  return project && (isFeatured(project) ? withImages(project) : withImage(project));
}

/**
 * Exactly what the 3D world needs (`WorldOptions` minus callbacks/DOM): ids,
 * artifacts, moods, evidence and the milestone count. No translatable text.
 */
export function getWorldData(): WorldData {
  return {
    projects: getFeaturedProjects().map((p) => ({
      id: p.id,
      artifact: p.artifact,
      mood: p.mood,
      ...(p.image?.texture ? { image: p.image.texture } : {}),
      ...(p.variants
        ? {
            variants: p.variants.map((v) => ({
              id: v.id,
              mood: v.mood,
              ...(v.image?.texture ? { image: v.image.texture } : {}),
            })),
          }
        : {}),
    })),
    skillGroups: SKILL_GROUPS.map((g) => ({
      id: g.id,
      skills: g.skills.map((s) => ({ name: s.name, evidence: s.evidence })),
    })),
    milestoneCount: MILESTONES.length,
  };
}
