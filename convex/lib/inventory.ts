/**
 * Shared vocabulary for the data inventory and the Registration Pack.
 *
 * The keys mirror Form DPR 1 of the Data Protection (Registration of Data
 * Controllers and Data Processors) Regulations, 2021 (First Schedule): data
 * subjects and personal data (Section 2), sensitive data (Section 3),
 * transfers (Section 4), risks and safeguards (Section 5), employees
 * (Section 6) and turnover (Section 7). Pure data: no Convex or React imports.
 */

export const ROLES = ["owner", "data_lead", "staff", "viewer"] as const;
export type Role = (typeof ROLES)[number];

/** Higher rank can do everything a lower rank can. */
export const ROLE_RANK: Record<Role, number> = {
  viewer: 0,
  staff: 1,
  data_lead: 2,
  owner: 3,
};

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  data_lead: "Data lead",
  staff: "Staff",
  viewer: "Viewer",
};

/** Data Protection Act 2019, s. 30(1). */
export const LAWFUL_BASES = [
  "consent",
  "contract",
  "legal_obligation",
  "vital_interests",
  "public_interest",
  "legitimate_interests",
] as const;
export type LawfulBasis = (typeof LAWFUL_BASES)[number];

export const LAWFUL_BASIS_LABELS: Record<LawfulBasis, string> = {
  consent: "Consent (s. 30(1)(a))",
  contract: "Contract with the parent or staff member (s. 30(1)(b)(i))",
  legal_obligation: "Legal obligation (s. 30(1)(b)(ii))",
  vital_interests: "Vital interests (s. 30(1)(b)(iii))",
  public_interest: "Public interest task (s. 30(1)(b)(iv))",
  legitimate_interests: "Legitimate interests (s. 30(1)(b)(vii))",
};

export const DATA_SUBJECTS = [
  "learners",
  "parents_guardians",
  "staff",
  "applicants",
  "alumni",
  "visitors",
  "supplier_contacts",
] as const;
export type DataSubject = (typeof DATA_SUBJECTS)[number];

export const DATA_SUBJECT_LABELS: Record<DataSubject, string> = {
  learners: "Learners",
  parents_guardians: "Parents and guardians",
  staff: "Staff",
  applicants: "Applicants for admission",
  alumni: "Alumni",
  visitors: "Visitors",
  supplier_contacts: "Supplier contacts",
};

/**
 * Sensitive personal data as defined in DPA s. 2 (race, health status, ethnic
 * social origin, conscience, belief, genetic and biometric data, property
 * details, marital status, family details, sex, sexual orientation), plus
 * "political opinion", which Form DPR 1 Section 3 also lists.
 */
export const SENSITIVE = [
  "ethnic_origin",
  "health",
  "belief",
  "family_details",
  "sex",
  "sexual_orientation",
  "biometric",
  "genetic",
  "property",
  "political_opinion",
] as const;
export type Sensitive = (typeof SENSITIVE)[number];

export const SENSITIVE_LABELS: Record<Sensitive, string> = {
  ethnic_origin: "Race or ethnic social origin",
  health: "Health status",
  belief: "Conscience, religious or philosophical belief",
  family_details: "Marital status and family details",
  sex: "Sex",
  sexual_orientation: "Sexual orientation",
  biometric: "Biometric data",
  genetic: "Genetic data",
  property: "Property details",
  political_opinion: "Political opinion",
};

/** Groups of people who are children: their data needs a parent's consent (DPA s. 33(1)). */
export const CHILD_SUBJECTS: readonly DataSubject[] = [
  "learners",
  "applicants",
];

export const involvesChildren = (subjects: readonly DataSubject[]) =>
  subjects.some((x) => CHILD_SUBJECTS.includes(x));

/** Form DPR 1, Section 6. */
export const STAFF_BANDS = ["1-9", "10-49", "50-99", "100+"] as const;
/** Form DPR 1, Section 7. */
export const TURNOVER_BANDS = [
  "under_2m",
  "2m_5m",
  "5m_10m",
  "10m_50m",
  "over_50m",
] as const;
export type TurnoverBand = (typeof TURNOVER_BANDS)[number];

export const TURNOVER_LABELS: Record<TurnoverBand, string> = {
  under_2m: "Less than KES 2,000,000",
  "2m_5m": "KES 2,000,000 up to 5,000,000",
  "5m_10m": "Over KES 5,000,000 up to 10,000,000",
  "10m_50m": "Over KES 10,000,000 up to 50,000,000",
  over_50m: "More than KES 50,000,000",
};

export const LEGAL_ESTABLISHMENTS = [
  "company",
  "sole_proprietor",
  "partnership",
  "trust_or_ngo",
  "religious_organisation",
  "other",
] as const;
export type LegalEstablishment = (typeof LEGAL_ESTABLISHMENTS)[number];

export const LEGAL_ESTABLISHMENT_LABELS: Record<LegalEstablishment, string> = {
  company: "Limited company",
  sole_proprietor: "Sole proprietor",
  partnership: "Partnership",
  trust_or_ngo: "Trust or NGO",
  religious_organisation: "Religious organisation",
  other: "Other",
};

export const LEARNER_SCOPES = ["all", "some", "none"] as const;
export type LearnerScope = (typeof LEARNER_SCOPES)[number];

/** The 47 counties, as named in the First Schedule to the Constitution of Kenya, 2010. */
export const COUNTIES = [
  "Mombasa",
  "Kwale",
  "Kilifi",
  "Tana River",
  "Lamu",
  "Taita/Taveta",
  "Garissa",
  "Wajir",
  "Mandera",
  "Marsabit",
  "Isiolo",
  "Meru",
  "Tharaka-Nithi",
  "Embu",
  "Kitui",
  "Machakos",
  "Makueni",
  "Nyandarua",
  "Nyeri",
  "Kirinyaga",
  "Murang'a",
  "Kiambu",
  "Turkana",
  "West Pokot",
  "Samburu",
  "Trans Nzoia",
  "Uasin Gishu",
  "Elgeyo/Marakwet",
  "Nandi",
  "Baringo",
  "Laikipia",
  "Nakuru",
  "Narok",
  "Kajiado",
  "Kericho",
  "Bomet",
  "Kakamega",
  "Vihiga",
  "Bungoma",
  "Busia",
  "Siaya",
  "Kisumu",
  "Homa Bay",
  "Migori",
  "Kisii",
  "Nyamira",
  "Nairobi City",
] as const;

export const LIMITS = {
  short: 120,
  long: 600,
  listItems: 20,
} as const;

// --------------------------------------------------------------- Templates

export type ActivityTemplate = {
  key: string;
  name: string;
  purpose: string;
  dataSubjects: DataSubject[];
  dataCategories: string[];
  sensitive: Sensitive[];
  lawfulBasis: LawfulBasis;
  retention: string;
  storage: string[];
};

/**
 * Processing typical of a Kenyan private school, drawn from the ODPC's
 * guidance for the education sector. The school reviews and edits each one.
 */
export const ACTIVITY_TEMPLATES: readonly ActivityTemplate[] = [
  {
    key: "admissions",
    name: "Admissions and enrolment",
    purpose: "Assess applications and enrol learners",
    dataSubjects: ["applicants", "learners", "parents_guardians"],
    dataCategories: [
      "Names",
      "Date of birth",
      "Birth certificate number",
      "Previous school reports",
      "Parents' contacts",
    ],
    sensitive: ["family_details"],
    // Core to the school place, so not "optional": the enrolment agreement.
    lawfulBasis: "contract",
    retention:
      "Unsuccessful applications: 1 year. Enrolled learners: as learner records",
    storage: ["School management system", "Paper admission files"],
  },
  {
    key: "learner_records",
    name: "Learner academic records",
    purpose: "Teach, assess and report on each learner's progress",
    dataSubjects: ["learners"],
    dataCategories: [
      "Names",
      "Sex",
      "Class",
      "Assessment results",
      "Report cards",
      "Attendance",
    ],
    sensitive: ["sex"],
    lawfulBasis: "contract",
    retention: "7 years after the learner leaves",
    storage: ["School management system"],
  },
  {
    key: "national_reporting",
    name: "Reporting to the Ministry and KNEC",
    purpose: "Register learners on NEMIS and for national examinations",
    dataSubjects: ["learners"],
    dataCategories: [
      "Names",
      "Sex",
      "Date of birth",
      "Birth certificate number",
      "Assessment numbers",
    ],
    sensitive: ["sex"],
    lawfulBasis: "legal_obligation",
    retention: "As required by the Ministry of Education and KNEC",
    storage: ["NEMIS", "KNEC portal"],
  },
  {
    key: "fees",
    name: "Fees and billing",
    purpose: "Invoice fees and record payments",
    dataSubjects: ["parents_guardians", "learners"],
    dataCategories: [
      "Payer names",
      "Phone numbers",
      "M-Pesa and bank references",
      "Fee balances",
    ],
    sensitive: [],
    lawfulBasis: "contract",
    retention: "At least 5 years, for tax records",
    storage: ["School management system", "M-Pesa statements", "Bank"],
  },
  {
    key: "health",
    name: "Health and medical care",
    purpose: "Give first aid, manage allergies and respond to emergencies",
    dataSubjects: ["learners"],
    dataCategories: [
      "Allergies",
      "Medical conditions",
      "Medication",
      "Emergency contacts",
    ],
    sensitive: ["health"],
    lawfulBasis: "consent",
    retention: "Until the learner leaves, then 1 year",
    storage: ["Sick bay register", "School management system"],
  },
  {
    key: "photos",
    name: "Photographs and media",
    purpose:
      "Publish photos and videos of school life on the website, social media and the prospectus",
    dataSubjects: ["learners", "staff"],
    dataCategories: ["Photographs", "Videos", "Names in captions"],
    sensitive: [],
    lawfulBasis: "consent",
    retention: "Until consent is withdrawn, then removed within 14 days",
    storage: ["Website", "Social media accounts", "Shared drive"],
  },
  {
    key: "parent_communication",
    name: "Communication with parents",
    purpose: "Send notices, reminders and emergency alerts",
    dataSubjects: ["parents_guardians"],
    dataCategories: [
      "Names",
      "Phone numbers",
      "Email addresses",
      "Learner's class",
    ],
    sensitive: ["family_details"],
    lawfulBasis: "contract",
    retention: "While the learner is enrolled",
    storage: ["Bulk SMS provider", "WhatsApp groups", "Email"],
  },
  {
    key: "transport",
    name: "School transport",
    purpose: "Plan routes and pick-up points",
    dataSubjects: ["learners", "parents_guardians"],
    dataCategories: [
      "Names",
      "Home area",
      "Pick-up point",
      "Parents' phone numbers",
    ],
    sensitive: [],
    lawfulBasis: "consent",
    retention: "While the learner uses school transport",
    storage: ["Transport register"],
  },
  {
    key: "staff_hr",
    name: "Staff records and payroll",
    purpose: "Employ staff, pay salaries and meet statutory deductions",
    dataSubjects: ["staff"],
    dataCategories: [
      "Names",
      "ID numbers",
      "KRA PIN",
      "Bank details",
      "TSC number",
      "Contracts",
    ],
    sensitive: ["health", "family_details"],
    lawfulBasis: "legal_obligation",
    retention: "5 years after employment ends",
    storage: ["Payroll system", "Personnel files"],
  },
  {
    key: "cctv",
    name: "CCTV and visitor management",
    purpose: "Keep learners, staff and property safe",
    dataSubjects: ["learners", "staff", "visitors"],
    dataCategories: ["CCTV footage", "Visitor names and ID numbers"],
    sensitive: [],
    lawfulBasis: "legitimate_interests",
    retention:
      "CCTV: 30 days unless needed for an incident. Visitor book: 1 year",
    storage: ["CCTV recorder", "Visitor book"],
  },
];

export type SupplierTemplate = {
  key: string;
  name: string;
  service: string;
  country: string;
  activityKeys: string[];
  learnerScope: LearnerScope;
};

export const SUPPLIER_TEMPLATES: readonly SupplierTemplate[] = [
  {
    key: "sms_system",
    name: "School management system",
    service: "Learner, fees and results records",
    country: "Kenya",
    activityKeys: ["admissions", "learner_records", "fees"],
    learnerScope: "all",
  },
  {
    key: "mpesa",
    name: "Safaricom M-Pesa",
    service: "Fee payments",
    country: "Kenya",
    activityKeys: ["fees"],
    learnerScope: "all",
  },
  {
    key: "bank",
    name: "School's bank",
    service: "Fee payments and payroll",
    country: "Kenya",
    activityKeys: ["fees", "staff_hr"],
    learnerScope: "all",
  },
  {
    key: "bulk_sms",
    name: "Bulk SMS provider",
    service: "Messages to parents",
    country: "Kenya",
    activityKeys: ["parent_communication"],
    learnerScope: "all",
  },
  {
    key: "whatsapp",
    name: "WhatsApp (Meta)",
    service: "Class and parent groups",
    country: "United States",
    activityKeys: ["parent_communication", "photos"],
    learnerScope: "some",
  },
  {
    key: "google",
    name: "Google Workspace",
    service: "Email, documents and storage",
    country: "United States",
    activityKeys: ["learner_records", "staff_hr"],
    learnerScope: "all",
  },
  {
    key: "microsoft",
    name: "Microsoft 365",
    service: "Email, documents and storage",
    country: "United States",
    activityKeys: ["learner_records", "staff_hr"],
    learnerScope: "all",
  },
  {
    key: "facebook",
    name: "Facebook and Instagram (Meta)",
    service: "School social media pages",
    country: "United States",
    activityKeys: ["photos"],
    learnerScope: "some",
  },
];

export type MeasureTemplate = { key: string; risk: string; safeguard: string };

/** Form DPR 1, Section 5 asks for risks and the safeguards against each. */
export const MEASURE_TEMPLATES: readonly MeasureTemplate[] = [
  {
    key: "unauthorised_access",
    risk: "Unauthorised access to learner records",
    safeguard:
      "Individual staff accounts, role-based access and multi-factor authentication",
  },
  {
    key: "lost_device",
    risk: "Loss or theft of a laptop or phone holding school data",
    safeguard:
      "Device passcodes and encryption; no learner data stored on personal devices",
  },
  {
    key: "paper_files",
    risk: "Paper files read or taken by unauthorised people",
    safeguard: "Locked cabinets in the office; keys held by named staff",
  },
  {
    key: "oversharing",
    risk: "Learner information shared in parent or staff WhatsApp groups",
    safeguard: "Messaging rules for staff, briefed every year",
  },
  {
    key: "photos_without_consent",
    risk: "Photographs published without a parent's consent",
    safeguard:
      "Consent recorded per child and purpose; photo lists checked before posting",
  },
  {
    key: "supplier_breach",
    risk: "A supplier suffers a data breach",
    safeguard:
      "Supplier register, written data processing terms and a 72-hour breach plan",
  },
  {
    key: "data_loss",
    risk: "Records lost through system failure",
    safeguard: "Regular backups held in a separate location",
  },
];
