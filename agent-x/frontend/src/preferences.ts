import { create } from "zustand";
type Preferences = {
  quality: string;
  theme: string;
  setQuality: (next: string) => void;
  setTheme: (next: string) => void;
};
export const usePreferences = create<Preferences>((set) => ({
  quality: localStorage.getItem("quality") || "auto",
  theme: localStorage.getItem("theme") || "midnight",
  setQuality: (quality) => {
    localStorage.setItem("quality", quality);
    set({ quality });
  },
  setTheme: (theme) => {
    localStorage.setItem("theme", theme);
    set({ theme });
  },
}));
