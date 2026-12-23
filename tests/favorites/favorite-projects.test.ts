import assert from "node:assert/strict";
import { test } from "node:test";
import {
  findFavoriteProjects,
  isFavoriteProject,
  useFavoriteProjectsStore,
} from "../../src/store/useFavoriteProjectsStore.ts";

function project(id: string, title: string, source = "Modrinth"): any {
  return { project_id: id, title, source };
}

test("a favorite is found by type, platform and name and removed by a second click", () => {
  const { toggleFavorite } = useFavoriteProjectsStore.getState();
  const sodium = project("a", "Sodium");
  toggleFavorite(sodium, "mod");
  toggleFavorite(project("a", "Same id elsewhere", "CurseForge"), "mod");
  toggleFavorite(project("b", "Terralith"), "datapack");

  const { favorites } = useFavoriteProjectsStore.getState();
  const titles = (type: any, term = "") =>
    findFavoriteProjects(favorites, "Modrinth" as any, type, term).map(({ title }) => title);
  assert.deepEqual(titles("mod"), ["Sodium"]);
  assert.deepEqual(titles("datapack", " terra "), ["Terralith"]);
  assert.deepEqual(titles("mod", "iris"), []);

  toggleFavorite(sodium, "mod");
  assert.equal(isFavoriteProject(useFavoriteProjectsStore.getState().favorites, sodium), false);
  assert.equal(useFavoriteProjectsStore.getState().favorites.length, 2);
});
