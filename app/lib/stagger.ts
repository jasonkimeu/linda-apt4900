import { type CSSProperties } from "react";

/** Stagger index for `.rise`, `.rise-solid` and scroll reveals (styles/marketing.css). */
export const stagger = (i: number) => ({ "--i": i }) as CSSProperties;
