import { create } from "zustand";
import { persist } from "zustand/middleware";
import { itemKey, type Collection, type CollectionItem } from "../lib/collections";

interface CollectionsState {
  collections: Collection[];
  createCollection: (name: string, items?: CollectionItem[]) => string;
  renameCollection: (id: string, name: string) => void;
  deleteCollection: (id: string) => void;
  toggleItem: (id: string, item: CollectionItem) => void;
  refreshItems: (id: string, fresh: Map<string, CollectionItem>) => void;
}

const change = (collections: Collection[], id: string, update: (collection: Collection) => Collection) =>
  collections.map((collection) => (collection.id === id ? update(collection) : collection));

export const useCollectionsStore = create<CollectionsState>()(
  persist(
    (set) => ({
      collections: [],

      createCollection: (name, items = []) => {
        const id = crypto.randomUUID();
        set((state) => ({ collections: [...state.collections, { id, name, items }] }));
        return id;
      },

      renameCollection: (id, name) =>
        set((state) => ({ collections: change(state.collections, id, (entry) => ({ ...entry, name })) })),

      deleteCollection: (id) =>
        set((state) => ({ collections: state.collections.filter((entry) => entry.id !== id) })),

      toggleItem: (id, item) =>
        set((state) => ({
          collections: change(state.collections, id, (entry) => {
            const others = entry.items.filter((saved) => itemKey(saved) !== itemKey(item));
            return { ...entry, items: others.length === entry.items.length ? [item, ...others] : others };
          }),
        })),

      refreshItems: (id, fresh) =>
        set((state) => ({
          collections: change(state.collections, id, (entry) => ({
            ...entry,
            items: entry.items.map((item) => fresh.get(itemKey(item)) ?? item),
          })),
        })),
    }),
    { name: "norisk-collections" },
  ),
);
