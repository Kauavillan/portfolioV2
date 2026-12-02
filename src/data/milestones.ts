import type { Milestone } from "./types";

// The career path, oldest first: studies and jobs, each dated by when it STARTED.
// Built from the owner's résumé (2026-12-01); the five older entries that tracked
// this portfolio's own git history (portfolio v1/v2, DeepQuiz, Entropyle, v3) were
// dropped: the projects already live in Work.
// A date is `YYYY-MM`, or `YYYY` when the month is not known.
// Texts live in `Journey.milestones.<id>.{title,text}` (en/pt).
// `milestoneCount` for the 3D helix is `MILESTONES.length`.

export const MILESTONES: readonly Milestone[] = [
  { id: "ufci-technical", date: "2020" },
  { id: "confraria", date: "2022-04" },
  { id: "ufci-degree", date: "2023-03" },
  { id: "lar-abrigo", date: "2023-04" },
  { id: "dto", date: "2024-03" },
  { id: "prion", date: "2024-06" },
];
