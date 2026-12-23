import { curseforgeToUnified, modrinthToUnified } from "../components/mods/ModDetailPage";
import { itemFromProject, itemKey, type CollectionItem, type ItemRef } from "../lib/collections";
import { ModPlatform, type UnifiedProjectDetails } from "../types/unified";
import { CurseForgeService } from "./curseforge-service";
import { ModrinthService } from "./modrinth-service";

async function loadModrinth(refs: ItemRef[]): Promise<UnifiedProjectDetails[]> {
  if (refs.length === 0) return [];
  const projects = await ModrinthService.getProjectDetails(refs.map((ref) => ref.id));
  return projects.map((project) => modrinthToUnified(project));
}

async function loadCurseForge(refs: ItemRef[]): Promise<UnifiedProjectDetails[]> {
  if (refs.length === 0) return [];
  const response = await CurseForgeService.getModsByIds(refs.map((ref) => Number(ref.id)));
  return response.data.map((mod) => curseforgeToUnified(mod));
}

export async function loadItems(known: (ItemRef & Partial<CollectionItem>)[]): Promise<Map<string, CollectionItem>> {
  const bySource = (source: ModPlatform) => known.filter((ref) => ref.source === source);
  const results = await Promise.allSettled([
    loadModrinth(bySource(ModPlatform.Modrinth)),
    loadCurseForge(bySource(ModPlatform.CurseForge)),
  ]);
  const projects = results.flatMap((result) => (result.status === "fulfilled" ? result.value : []));
  const failed = results.find((result) => result.status === "rejected");
  if (failed && projects.length === 0) throw failed.reason;

  const items = new Map<string, CollectionItem>();
  for (const project of projects) {
    const ref = known.find((entry) => entry.source === project.source && [project.id, project.slug].includes(entry.id));
    if (!ref) continue;
    const item = itemFromProject(project);
    const author = project.source === ModPlatform.Modrinth ? (ref.author ?? "") : item.author;
    items.set(itemKey(item), { ...item, projectType: ref.projectType, author });
  }
  return items;
}
