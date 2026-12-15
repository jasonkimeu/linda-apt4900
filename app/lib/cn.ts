import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/** tailwind-merge taught about Linda's custom radius tokens. */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      radius: ["control", "group", "card", "sheet"],
    },
  },
});

/** Merge class names, letting later Tailwind utilities win over earlier ones. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
