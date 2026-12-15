/**
 * Consent purposes Kenyan private schools commonly ask parents about
 * (docs/ARCHITECTURE.md §6.2). Titles are short because they appear,
 * numbered, in the SMS; descriptions appear on the consent page. Each asks
 * for consent only where consent is the right lawful basis (DPA s. 30(1)):
 * running the school (records, fees, national reporting) does not.
 */
export type PurposeTemplate = {
  key: string;
  title: string;
  plainDescription: string;
  validMonths: number;
};

export const PURPOSE_TEMPLATES: readonly PurposeTemplate[] = [
  {
    key: "photos_website",
    title: "Photos on school website",
    plainDescription:
      "Photos and videos of your child at school events on the school's website, with no surname.",
    validMonths: 12,
  },
  {
    key: "photos_social",
    title: "Photos on social media",
    plainDescription:
      "Photos and videos of your child on the school's Facebook, Instagram or WhatsApp channels, with no surname.",
    validMonths: 12,
  },
  {
    key: "photos_print",
    title: "Photos in brochures",
    plainDescription:
      "Photos of your child in printed brochures, banners and adverts for the school.",
    validMonths: 12,
  },
  {
    key: "trips",
    title: "Details for school trips",
    plainDescription:
      "Sharing your child's name, class and emergency contact with the venue and transport company for school trips.",
    validMonths: 12,
  },
  {
    key: "class_contacts",
    title: "Class parents' contact list",
    plainDescription:
      "Sharing your name and phone number with other parents in your child's class, for example in a class WhatsApp group.",
    validMonths: 12,
  },
  {
    key: "results_display",
    title: "Results on notice boards",
    plainDescription:
      "Showing your child's name with prizes or top results on school notice boards and at prize-giving.",
    validMonths: 12,
  },
  {
    key: "health_screening",
    title: "Health screening",
    plainDescription:
      "Eye, dental or hearing checks by visiting health workers at school, with results shared with you and the school nurse.",
    validMonths: 12,
  },
];

export const MAX_PURPOSES = 30;
/**
 * Purposes being asked about at once. Keeps every learner-list read within
 * one transaction (MAX_LEARNERS × this many status rows) and parents' SMS few.
 */
export const MAX_ACTIVE_PURPOSES = 10;

/** Purposes per campaign: more would not fit in two SMS segments. */
export const MAX_PURPOSES_PER_CAMPAIGN = 3;
export const TITLE_MAX = 28;
