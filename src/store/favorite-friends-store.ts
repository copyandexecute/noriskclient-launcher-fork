import { create } from "zustand";
import { persist } from "zustand/middleware";

interface FavoriteFriendsState {
  favoriteFriends: string[];
  toggleFavoriteFriend: (uuid: string) => void;
  removeFavoriteFriend: (uuid: string) => void;
}

export const useFavoriteFriendsStore = create<FavoriteFriendsState>()(
  persist(
    (set) => ({
      favoriteFriends: [],

      toggleFavoriteFriend: (uuid) => {
        const id = uuid.toLowerCase();
        set(({ favoriteFriends }) => ({
          favoriteFriends: favoriteFriends.includes(id)
            ? favoriteFriends.filter((favorite) => favorite !== id)
            : [...favoriteFriends, id],
        }));
      },

      removeFavoriteFriend: (uuid) => {
        const id = uuid.toLowerCase();
        set(({ favoriteFriends }) => ({ favoriteFriends: favoriteFriends.filter((favorite) => favorite !== id) }));
      },
    }),
    { name: "norisk-favorite-friends" },
  ),
);
