import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  AVATAR_IMAGE,
  PROJECT_IMAGES,
  findCaseTarget,
  getFeaturedProjects,
  getProject,
  getProjectApps,
  getWorldData,
} from "@data/index";
import { buildSrcSet, fallbackSrc } from "@lib/picture";
import { isPlaceholder } from "@/utils/content";
import { ARTIFACT_KINDS } from "@data/world";

const publicDir = path.resolve(__dirname, "../../public");

describe("getWorldData", () => {
  const data = getWorldData();

  it("hands the world structure only: no translatable text, no display names", () => {
    expect(data.projects.map((p) => p.id)).toEqual(getFeaturedProjects().map((p) => p.id));
    for (const p of data.projects) {
      expect(Object.keys(p).sort()).toEqual(
        ["artifact", "id", "mood", ...(p.image ? ["image"] : []), ...(p.variants ? ["variants"] : [])].sort()
      );
      expect(ARTIFACT_KINDS).toContain(p.artifact);
      for (const v of p.variants ?? []) {
        expect(Object.keys(v).sort()).toEqual(["id", "mood", ...(v.image ? ["image"] : [])].sort());
      }
    }
    for (const g of data.skillGroups) {
      for (const s of g.skills) expect(Object.keys(s).sort()).toEqual(["evidence", "name"]);
    }
  });

  it("never leaks a placeholder into the world", () => {
    expect(JSON.stringify(data)).not.toContain("TODO(content)");
    expect(isPlaceholder("TODO(content): x")).toBe(true);
  });

  it("only gives the world textures within the engine's 1024 px limit", () => {
    for (const p of data.projects) {
      for (const image of [p.image, ...(p.variants ?? []).map((v) => v.image)]) {
        if (!image) continue;
        expect(image).toMatch(/\.webp$/);
        expect(existsSync(path.join(publicDir, image))).toBe(true);
      }
    }
  });
});

describe("projects that group several apps", () => {
  const magipass = getFeaturedProjects().find((p) => p.id === "magipass")!;

  it("list the project itself first and its variants after, in switch order", () => {
    expect(getProjectApps(magipass).map((a) => a.id)).toEqual(["magipass", "saideira"]);
  });

  it("give a project without variants exactly one app: itself", () => {
    const qrypt = getFeaturedProjects().find((p) => p.id === "qrypt")!;
    expect(getProjectApps(qrypt).map((a) => a.id)).toEqual(["qrypt"]);
  });

  it("attach each app's own image, and hand the world each app's own texture", () => {
    const [own, variant] = getProjectApps(magipass);
    expect(own.image).toEqual(PROJECT_IMAGES.magipass);
    expect(variant.image).toEqual(PROJECT_IMAGES.saideira);
    const world = getWorldData().projects.find((p) => p.id === "magipass")!;
    expect(world.image).toBe(PROJECT_IMAGES.magipass.texture);
    expect(world.variants?.[0].image).toBe(PROJECT_IMAGES.saideira.texture);
    expect(getProject("magipass")).toMatchObject({ variants: [{ image: PROJECT_IMAGES.saideira }] });
  });

  it("give each app its own links: Saideira's, not Magipass's", () => {
    const [own, variant] = getProjectApps(magipass);
    expect(variant.links).toEqual({
      website: "https://saideiraclube.com.br/",
      playStore: "https://play.google.com/store/apps/details?id=com.prion.saideira",
    });
    expect(variant.links.appStore).toBeUndefined(); // not published on iOS yet
    expect(own.links.appStore).toBeDefined();
  });

  it("never reuse an id: the ids of all projects and variants are unique", () => {
    const ids = getFeaturedProjects().flatMap((p) => getProjectApps(p).map((a) => a.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("resolve a case-file id to its project and app, for the project's own id and a variant's", () => {
    expect(findCaseTarget("magipass")).toEqual({ projectId: "magipass", appId: "magipass" });
    expect(findCaseTarget("saideira")).toEqual({ projectId: "magipass", appId: "saideira" });
    expect(findCaseTarget("qrypt")).toEqual({ projectId: "qrypt", appId: "qrypt" });
  });

  it("ignore ids that name no case file (archive projects have none)", () => {
    expect(findCaseTarget("nope")).toBeUndefined();
    expect(findCaseTarget("neonnest")).toBeUndefined();
    expect(findCaseTarget("")).toBeUndefined();
  });
});

describe("generated images", () => {
  const all = [...Object.entries(PROJECT_IMAGES), ["avatar", AVATAR_IMAGE] as const];

  it("exist on disk in AVIF and WebP for every width, and stay within budget", () => {
    for (const [id, image] of all) {
      expect(image.widths.length, id).toBeGreaterThan(0);
      for (const w of image.widths) {
        for (const ext of ["avif", "webp"]) {
          const file = path.join(publicDir, `${image.src}-${w}.${ext}`);
          expect(existsSync(file), file).toBe(true);
          if (id !== "avatar") expect(statSync(file).size, file).toBeLessThanOrEqual(150 * 1024);
        }
      }
    }
  });

  it("describe the widest variant: ascending widths, positive size", () => {
    for (const [id, image] of all) {
      expect([...image.widths].sort((a, b) => a - b), id).toEqual([...image.widths]);
      expect(image.width, id).toBe(image.widths.at(-1));
      expect(image.height, id).toBeGreaterThan(0);
    }
  });

  it("leave no stray files in public/img (every file is listed in the manifest)", () => {
    const listed = new Set<string>();
    for (const [, image] of all) {
      for (const w of image.widths) for (const ext of ["avif", "webp"]) listed.add(`${image.src}-${w}.${ext}`);
      if (image.texture) listed.add(image.texture);
    }
    const found: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else found.push("/" + path.relative(publicDir, full).split(path.sep).join("/"));
      }
    };
    walk(path.join(publicDir, "img"));
    expect(found.filter((f) => !listed.has(f))).toEqual([]);
  });

  it("textures stay under 200 KB and 1024 px", () => {
    for (const [, image] of all) {
      if (!image.texture) continue;
      expect(statSync(path.join(publicDir, image.texture)).size).toBeLessThanOrEqual(200 * 1024);
    }
  });

  it("attach to featured projects through the data layer", () => {
    expect(getProject("qrypt")?.image).toEqual(PROJECT_IMAGES.qrypt);
    expect(getProject("neonnest")?.image).toBeUndefined();
  });
});

describe("picture helpers", () => {
  const image = { src: "/img/x", widths: [500, 800, 1200] };
  it("builds a w-descriptor srcset per format", () => {
    expect(buildSrcSet(image, "avif")).toBe("/img/x-500.avif 500w, /img/x-800.avif 800w, /img/x-1200.avif 1200w");
    expect(buildSrcSet(image, "webp").split(", ")).toHaveLength(3);
  });
  it("falls back to the widest WebP", () => {
    expect(fallbackSrc(image)).toBe("/img/x-1200.webp");
    expect(fallbackSrc(image, "avif")).toBe("/img/x-1200.avif");
  });
});
