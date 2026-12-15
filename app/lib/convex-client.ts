import { ConvexReactClient } from "convex/react";

/** One client per page load, created on first use in the browser only. */
let client: ConvexReactClient | null = null;

/** Shared by the staff app and the public Parent Trust page: one connection per tab. */
export function getConvex(url: string): ConvexReactClient {
  client ??= new ConvexReactClient(url);
  return client;
}
