import { create } from "zustand";
import { parseLocalDate, getLocalDateISO } from "../utils/dateUtils";

type DateStore = {
  homeDateISO: string;
  setHomeDateISO: (iso: string) => void;
};

export const useDateStore = create<DateStore>((set) => ({
  homeDateISO: getLocalDateISO(),
  setHomeDateISO: (iso) => {
    if (parseLocalDate(iso) === null) return;

    set({ homeDateISO: iso });
  },
}));
