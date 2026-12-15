/**
 * Public site facts in one place. `SITE_URL` is the canonical origin used for
 * Open Graph tags and the sitemap; switch it when the domain arrives
 *.
 */
export const SITE = {
  name: "Linda",
  url: "https://linda.jasonkimeu.workers.dev",
  operator: "Jason Kimeu",
  city: "Nairobi, Kenya",
  tagline: "Data protection your school can prove.",
  disclaimer:
    "Linda is a compliance workflow tool. It is not legal advice and is not affiliated with or endorsed by the Office of the Data Protection Commissioner.",
} as const;

/** Standard meta tags for a public page. */
export function pageMeta(title: string, description: string, path: string) {
  const url = `${SITE.url}${path}`;
  return [
    { title },
    { name: "description", content: description },
    { tagName: "link", rel: "canonical", href: url },
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: SITE.name },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:url", content: url },
    { property: "og:image", content: `${SITE.url}/og.png` },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { name: "twitter:card", content: "summary_large_image" },
  ];
}
