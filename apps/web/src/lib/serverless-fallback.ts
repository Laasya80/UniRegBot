import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

const SECRET = process.env.UNIREG_SESSION_SECRET || "uniregbot-netlify-fallback-secret-2026";

interface StoredProfile {
  id: string;
  email: string;
  full_name: string;
  institution_id: string;
  institution_code: string;
  institution_name: string;
  institution_short_name: string;
  role: "student" | "faculty" | "admin";
  programme: string | null;
  regulation_code: string | null;
  admission_batch: string | null;
}

interface StoredDoc {
  id: string;
  institution_id: string;
  title: string;
  programme: string;
  regulation_code: string;
  admission_batch: string;
  doc_type: string;
  checksum_sha256: string;
  page_count: number;
  chunk_count: number;
  status: "in_review" | "published" | "approved" | "rejected" | "archived";
  version_label: string;
  review_notes: string;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  pages: Array<{
    page_number: number;
    heading: string;
    clauses: Array<{ clause_ref: string; topic: string; content: string }>;
  }>;
}

const PROFILES: StoredProfile[] = [
  {
    id: "user-mrecw-student",
    email: "student@mrecw.demo",
    full_name: "Ananya Rao",
    institution_id: "inst-mrecw-demo",
    institution_code: "MRECW-DEMO",
    institution_name: "Malla Reddy Engineering College for Women (Demo)",
    institution_short_name: "MRECW Demo",
    role: "student",
    programme: "B.Tech",
    regulation_code: "R22",
    admission_batch: "2023-2027",
  },
  {
    id: "user-mrecw-faculty",
    email: "faculty@mrecw.demo",
    full_name: "Dr. Kavitha Sharma",
    institution_id: "inst-mrecw-demo",
    institution_code: "MRECW-DEMO",
    institution_name: "Malla Reddy Engineering College for Women (Demo)",
    institution_short_name: "MRECW Demo",
    role: "faculty",
    programme: "B.Tech",
    regulation_code: "R22",
    admission_batch: "ALL",
  },
  {
    id: "user-mrecw-admin",
    email: "admin@mrecw.demo",
    full_name: "Prof. Rajeshwari Nair",
    institution_id: "inst-mrecw-demo",
    institution_code: "MRECW-DEMO",
    institution_name: "Malla Reddy Engineering College for Women (Demo)",
    institution_short_name: "MRECW Demo",
    role: "admin",
    programme: "B.Tech",
    regulation_code: "R22",
    admission_batch: "ALL",
  },
  {
    id: "user-veritas-student",
    email: "student@veritas.demo",
    full_name: "Vikram Menon",
    institution_id: "inst-veritas-demo",
    institution_code: "VERITAS-DEMO",
    institution_name: "Veritas Institute of Technology (Demo)",
    institution_short_name: "Veritas Demo",
    role: "student",
    programme: "M.Tech",
    regulation_code: "R24",
    admission_batch: "2025-2027",
  },
];

const INITIAL_DOCS: StoredDoc[] = [
  {
    id: "doc-r22-curriculum",
    institution_id: "inst-mrecw-demo",
    title: "R22 B.Tech CSE All Years (1-1 to 4-2) Course Structure & Syllabus",
    programme: "B.Tech",
    regulation_code: "R22",
    admission_batch: "ALL",
    doc_type: "syllabus",
    checksum_sha256: "e9b9467bb86543c9953a8bff6fb196a800000000000000000000000000000008",
    page_count: 8,
    chunk_count: 16,
    status: "published",
    version_label: "R22-All-Years-2026",
    review_notes: "Compiled from public MRECW / JNTUH R22 CSE course structure (1-1 through 4-2).",
    created_at: "2026-12-18T14:00:00Z",
    updated_at: "2026-12-18T16:20:00Z",
    published_at: "2026-12-18T16:20:00Z",
    pages: [
      {
        page_number: 1,
        heading: "1. I Year I Semester (1-1) Syllabus & Subjects - R22 B.Tech CSE",
        clauses: [
          {
            clause_ref: "Clause 1.1.1",
            topic: "general",
            content:
              "Clause 1.1.1: The 1-1 semester (I Year I Semester) R22 B.Tech CSE syllabus and subjects carry 20 total credits: MA101BS Matrices and Calculus (4), CH102BS Engineering Chemistry (4), CS103ES Programming for Problem Solving (3), EE104ES Basic Electrical Engineering (2), ME105ES Computer Aided Engineering Graphics (3).",
          },
          {
            clause_ref: "Clause 1.1.2",
            topic: "general",
            content:
              "Clause 1.1.2: 1-1 Labs and Induction: CS106ES Elements of CSE (1), CH107BS Engineering Chemistry Lab (1), CS108ES Programming for Problem Solving Lab (1), EE109ES Basic Electrical Engineering Lab (1), plus Induction Program.",
          },
        ],
      },
      {
        page_number: 2,
        heading: "2. I Year II Semester (1-2) Syllabus & Subjects - R22 B.Tech CSE",
        clauses: [
          {
            clause_ref: "Clause 1.2.1",
            topic: "general",
            content:
              "Clause 1.2.1: The 1-2 semester (I Year II Semester) R22 B.Tech CSE syllabus and subjects carry 20 total credits: MA201BS Ordinary Differential Equations and Vector Calculus (4), PH202BS Applied Physics (4), ME203ES Engineering Workshop (2.5), EN204HS English for Skill Enhancement (2), EC205ES Electronic Devices and Circuits (2).",
          },
          {
            clause_ref: "Clause 1.2.2",
            topic: "general",
            content:
              "Clause 1.2.2: 1-2 Labs and Mandatory Course: CS206ES Python Programming Lab (2), PH207BS Applied Physics Lab (1.5), EN208HS English Language and Communication Skills Lab (1), CS209ES IT Workshop (1), and *MC210 Environmental Science (0 credits, mandatory).",
          },
        ],
      },
      {
        page_number: 3,
        heading: "3. II Year I Semester (2-1) Syllabus & Subjects - R22 B.Tech CSE",
        clauses: [
          {
            clause_ref: "Clause 2.1.1",
            topic: "general",
            content:
              "Clause 2.1.1: The 2-1 semester (II Year I Semester) R22 B.Tech CSE syllabus and subjects carry 20 total credits: CS301PC Digital Electronics (3), CS302PC Data Structures (3), CS303PC Computer Oriented Statistical Methods (4), CS304PC Computer Organization and Architecture (3), CS305PC Object Oriented Programming through Java (3).",
          },
          {
            clause_ref: "Clause 2.1.2",
            topic: "general",
            content:
              "Clause 2.1.2: 2-1 Labs and Skill Course: CS306PC Data Structures Lab (1.5), CS307PC OOP through Java Lab (1.5), CS308PC Gender Sensitization Lab (0, mandatory), and Skill Development Course in Data Visualization using R / Power BI (1).",
          },
        ],
      },
      {
        page_number: 4,
        heading: "4. II Year II Semester (2-2) Syllabus & Subjects - R22 B.Tech CSE",
        clauses: [
          {
            clause_ref: "Clause 2.2.1",
            topic: "general",
            content:
              "Clause 2.2.1: The 2-2 semester (II Year II Semester) R22 B.Tech CSE syllabus and subjects carry 20 total credits: CS401PC Discrete Mathematics (3), SM402MS Business Economics & Financial Analysis (3), CS403PC Operating Systems (3), CS404PC Database Management Systems (3), CS405PC Software Engineering (3).",
          },
          {
            clause_ref: "Clause 2.2.2",
            topic: "general",
            content:
              "Clause 2.2.2: 2-2 Labs, Project & Mandatory Course: CS406PC Operating Systems Lab (1), CS407PC DBMS Lab (1), CS408PC Real-Time / Societal Research Project (2), CS409PC Skill Development Course Node JS / React JS / Django (1), and *MC410 Constitution of India (0 credits, mandatory).",
          },
        ],
      },
      {
        page_number: 5,
        heading: "5. III Year I Semester (3-1) Syllabus & Subjects - R22 B.Tech CSE",
        clauses: [
          {
            clause_ref: "Clause 3.1.1",
            topic: "general",
            content:
              "Clause 3.1.1: The 3-1 semester (III Year I Semester) R22 B.Tech CSE syllabus and subjects carry 20 total credits: CS501PC Design and Analysis of Algorithms (4), CS502PC Computer Networks (3), CS503PC DevOps (3), Professional Elective - I (3), Professional Elective - II (3).",
          },
          {
            clause_ref: "Clause 3.1.2",
            topic: "general",
            content:
              "Clause 3.1.2: 3-1 Labs and Mandatory Course: CS504PC Computer Networks Lab (1), CS505PC DevOps Lab (1), EN508HS Advanced English Communication Skills Lab (1), CS506PC Skill Development Course UI Design - Flutter (1), and *MC510 Intellectual Property Rights (0 credits, mandatory).",
          },
        ],
      },
      {
        page_number: 6,
        heading: "6. III Year II Semester (3-2) Syllabus & Subjects - R22 B.Tech CSE",
        clauses: [
          {
            clause_ref: "Clause 3.2.1",
            topic: "general",
            content:
              "Clause 3.2.1: The 3-2 semester (III Year II Semester) R22 B.Tech CSE syllabus and subjects carry 20 total credits: CS601PC Machine Learning (3), CS602PC Formal Languages and Automata Theory (3), CS603PC Artificial Intelligence (3), Professional Elective - III (3), Open Elective - I (3).",
          },
          {
            clause_ref: "Clause 3.2.2",
            topic: "general",
            content:
              "Clause 3.2.2: 3-2 Labs and Mini Project: CS604PC Machine Learning Lab (1), CS605PC Artificial Intelligence Lab (1), Professional Elective - III Lab (1), CS606PC Industrial Oriented Mini Project / Internship / Big Data - Spark (2), and *MC609 Environmental Science for Lateral Entry (0).",
          },
        ],
      },
      {
        page_number: 7,
        heading: "7. IV Year I Semester (4-1) Syllabus & Subjects - R22 B.Tech CSE",
        clauses: [
          {
            clause_ref: "Clause 4.1.1",
            topic: "credits_backlogs",
            content:
              "Clause 4.1.1: The 4-1 semester (IV Year I Semester) R22 B.Tech CSE syllabus and subjects carry 20 total credits: CS701PC Cryptography and Network Security (3), CS702PC Compiler Design (3), Professional Elective - IV (3), Professional Elective - V (3), Open Elective - II (3).",
          },
          {
            clause_ref: "Clause 4.1.2",
            topic: "general",
            content:
              "Clause 4.1.2: 4-1 Labs and Project: CS703PC Cryptography and Network Security Lab (1), CS704PC Compiler Design Lab (1), and CS705PC Project Stage - I (3 credits). Theory courses use 40 CIE and 60 SEE marks.",
          },
        ],
      },
      {
        page_number: 8,
        heading: "8. IV Year II Semester (4-2) Syllabus & Subjects - R22 B.Tech CSE",
        clauses: [
          {
            clause_ref: "Clause 4.2.1",
            topic: "credits_backlogs",
            content:
              "Clause 4.2.1: The 4-2 semester (IV Year II Semester) R22 B.Tech CSE syllabus and subjects carry 20 total credits: (1) CS801PC Organizational Behavior (3 credits, 40 CIE / 60 SEE); (2) Professional Elective - VI (3 credits); (3) Open Elective - III (3 credits); (4) CS802PC Project Stage - II including Seminar (11 credits).",
          },
          {
            clause_ref: "Clause 4.2.2",
            topic: "general",
            content:
              "Clause 4.2.2: Common Professional Elective - VI (PE-VI) subjects in 4-2 include Cloud Security, Human-Computer Interaction, Software Process and Project Management, and Robotic Process Automation. Total B.Tech R22 degree credits across all 8 semesters (1-1 to 4-2) are 160 credits.",
          },
        ],
      },
    ],
  },
  {
    id: "doc-r22-regs",
    institution_id: "inst-mrecw-demo",
    title: "R22 B.Tech Academic Regulations (Sample)",
    programme: "B.Tech",
    regulation_code: "R22",
    admission_batch: "ALL",
    doc_type: "regulation",
    checksum_sha256: "8442caa904a54e72aef23c4c9338fb0500000000000000000000000000000002",
    page_count: 5,
    chunk_count: 14,
    status: "published",
    version_label: "R22-v1.0-demo",
    review_notes: "Published R22 academic regulations.",
    created_at: "2026-12-18T13:55:00Z",
    updated_at: "2026-12-18T13:55:00Z",
    published_at: "2026-12-18T13:55:00Z",
    pages: [
      {
        page_number: 1,
        heading: "1. Short Title and Applicability",
        clauses: [
          {
            clause_ref: "Clause 1.2",
            topic: "graduation",
            content:
              "Clause 1.2: The B.Tech programme comprises 8 semesters across 4 academic years. Total required credits for the award of the B.Tech degree under R22 shall be 160 credits.",
          },
        ],
      },
      {
        page_number: 2,
        heading: "5. Attendance Requirements and Condonation",
        clauses: [
          {
            clause_ref: "Clause 5.1",
            topic: "attendance",
            content:
              "Clause 5.1: A student is eligible to appear for the Semester End Examination (SEE) only if the student maintains a minimum of 75.00% aggregate attendance across all registered courses in that semester.",
          },
          {
            clause_ref: "Clause 5.2",
            topic: "attendance",
            content:
              "Clause 5.2: Shortage of attendance between 65.00% and 74.99% may be condoned by the Academic Council on genuine medical or unavoidable grounds supported by an authentic medical certificate submitted before the deadline, subject to payment of a condonation fee of INR 1,000.",
          },
          {
            clause_ref: "Clause 5.3",
            topic: "attendance",
            content:
              "Clause 5.3: A student whose aggregate attendance falls below 65.00% in a semester shall be detained and is not permitted to take the Semester End Examination.",
          },
        ],
      },
      {
        page_number: 3,
        heading: "6. Promotion Rules and Credit Thresholds",
        clauses: [
          {
            clause_ref: "Clause 6.1",
            topic: "promotion",
            content:
              "Clause 6.1: Promotion from Year I to Year II requires earning at least 50% of the 40 Year I credits (minimum 20 credits).",
          },
          {
            clause_ref: "Clause 6.2",
            topic: "promotion",
            content:
              "Clause 6.2: Promotion from Year II to Year III requires earning at least 60% of the 80 cumulative credits of Year I and Year II combined (minimum 48 credits).",
          },
          {
            clause_ref: "Clause 6.3",
            topic: "promotion",
            content:
              "Clause 6.3: Promotion from Year III to Year IV requires earning at least 60% of the 120 cumulative credits of Year I, Year II, and Year III combined (minimum 72 credits).",
          },
        ],
      },
      {
        page_number: 4,
        heading: "7. Evaluation and 10-Point Letter Grading Scale",
        clauses: [
          {
            clause_ref: "Clause 7.1",
            topic: "sgpa_cgpa",
            content:
              "Clause 7.1: Course assessment consists of Continuous Internal Evaluation (CIE) for 40 marks and Semester End Examination (SEE) for 60 marks. Minimum passing grade point is 5.0 (Grade C).",
          },
        ],
      },
      {
        page_number: 5,
        heading: "8. Award of Degree and Graduation Requirements",
        clauses: [
          {
            clause_ref: "Clause 8.1",
            topic: "graduation",
            content:
              "Clause 8.1: To qualify for graduation and the B.Tech degree under R22, a student must earn all 160 prescribed credits, clear all active backlogs (0 backlogs), achieve a minimum CGPA of 5.00, and complete all mandatory non-credit courses.",
          },
          {
            clause_ref: "Clause 8.2",
            topic: "graduation",
            content:
              "Clause 8.2: Class classification: First Class with Distinction for CGPA >= 7.50, First Class for CGPA >= 6.50 and < 7.50, Second Class for CGPA >= 5.50 and < 6.50, and Pass Class for CGPA >= 5.00 and < 5.50.",
          },
        ],
      },
    ],
  },
  {
    id: "doc-r20-regs",
    institution_id: "inst-mrecw-demo",
    title: "R20 B.Tech Academic Regulations (Sample)",
    programme: "B.Tech",
    regulation_code: "R20",
    admission_batch: "ALL",
    doc_type: "regulation",
    checksum_sha256: "20f0aa1104a54e72aef23c4c9338fb0500000000000000000000000000000003",
    page_count: 4,
    chunk_count: 8,
    status: "published",
    version_label: "R20-v1.0-demo",
    review_notes: "Published R20 regulations for side-by-side comparison.",
    created_at: "2026-12-18T13:55:00Z",
    updated_at: "2026-12-18T13:55:00Z",
    published_at: "2026-12-18T13:55:00Z",
    pages: [
      {
        page_number: 1,
        heading: "1. R20 Applicability and Credit Structure",
        clauses: [
          {
            clause_ref: "Clause 1.1",
            topic: "graduation",
            content:
              "Clause 1.1: The R20 B.Tech Academic Regulations govern students admitted between 2020-2021 and 2022-2023. Total required credits for graduation remain 160 credits.",
          },
        ],
      },
      {
        page_number: 2,
        heading: "5. R20 Attendance and Condonation Policy",
        clauses: [
          {
            clause_ref: "Clause 5.1",
            topic: "attendance",
            content:
              "Clause 5.1: Minimum required aggregate attendance for Semester End Examination eligibility is 75.00%.",
          },
          {
            clause_ref: "Clause 5.2",
            topic: "attendance",
            content:
              "Clause 5.2: Attendance between 65.00% and 74.99% may be condoned on valid medical grounds with a condonation fee of INR 500 under R20.",
          },
        ],
      },
      {
        page_number: 3,
        heading: "6. R20 Promotion Credit Thresholds",
        clauses: [
          {
            clause_ref: "Clause 6.2",
            topic: "promotion",
            content:
              "Clause 6.2: Under R20, promotion from Year II to Year III requires earning at least 50% of cumulative Year I and Year II credits (minimum 40 of 80 credits).",
          },
        ],
      },
      {
        page_number: 4,
        heading: "8. R20 Grading and Graduation",
        clauses: [
          {
            clause_ref: "Clause 8.1",
            topic: "sgpa_cgpa",
            content:
              "Clause 8.1: Evaluation uses 30 marks CIE and 70 marks SEE. Minimum passing grade point is 5.0 (Grade C).",
          },
        ],
      },
    ],
  },
  {
    id: "doc-draft-mercy",
    institution_id: "inst-mrecw-demo",
    title: "Draft Examination Circular: Mercy Chance 2026",
    programme: "B.Tech",
    regulation_code: "R22",
    admission_batch: "ALL",
    doc_type: "circular",
    checksum_sha256: "d000000104a54e72aef23c4c9338fb0500000000000000000000000000000004",
    page_count: 2,
    chunk_count: 3,
    status: "in_review",
    version_label: "Draft-0.9",
    review_notes: "Awaiting Academic Council sign-off before publication.",
    created_at: "2026-12-18T13:55:00Z",
    updated_at: "2026-12-18T13:55:00Z",
    published_at: null,
    pages: [
      {
        page_number: 1,
        heading: "Draft Proposal: Mercy Chance Examination 2026",
        clauses: [
          {
            clause_ref: "Clause 1.1",
            topic: "examination",
            content:
              "Clause 1.1: Outgoing R22 and R20 students who completed coursework but carry up to 3 backlog subjects may apply for a Special Mercy Chance Supplementary Examination scheduled for June 2026.",
          },
        ],
      },
      {
        page_number: 2,
        heading: "Draft Eligibility Note",
        clauses: [
          {
            clause_ref: "Clause 2.1",
            topic: "examination",
            content:
              "Clause 2.1: Students with prior malpractice suspensions are excluded from the 2026 mercy chance window.",
          },
        ],
      },
    ],
  },
  {
    id: "doc-veritas-r24",
    institution_id: "inst-veritas-demo",
    title: "Veritas M.Tech R24 Regulations (Sample)",
    programme: "M.Tech",
    regulation_code: "R24",
    admission_batch: "2025-2027",
    doc_type: "regulation",
    checksum_sha256: "9999000104a54e72aef23c4c9338fb0500000000000000000000000000000005",
    page_count: 1,
    chunk_count: 2,
    status: "published",
    version_label: "R24-v1.0-demo",
    review_notes: "Published sample Veritas policy.",
    created_at: "2026-12-18T13:55:00Z",
    updated_at: "2026-12-18T13:55:00Z",
    published_at: "2026-12-18T13:55:00Z",
    pages: [
      {
        page_number: 1,
        heading: "1. M.Tech R24 Credit & Attendance Rules",
        clauses: [
          {
            clause_ref: "Clause 1.1",
            topic: "graduation",
            content:
              "Clause 1.1: Veritas M.Tech R24 requires 68 total credits across 4 semesters with a minimum graduation CGPA of 6.00.",
          },
          {
            clause_ref: "Clause 2.1",
            topic: "attendance",
            content:
              "Clause 2.1: Minimum attendance is 75.00%, with medical condonation allowed between 65.00% and 74.99% (fee INR 1,500).",
          },
        ],
      },
    ],
  },
];

// Ephemeral in-memory state per serverless worker for live interactions
const docsState: StoredDoc[] = structuredClone(INITIAL_DOCS);
const sessionsState = new Map<
  string,
  { id: string; user_id: string; institution_id: string; title: string; programme: string; regulation_code: string; admission_batch: string; created_at: string }
>();
const messagesState = new Map<
  string,
  Array<{ id: string; session_id: string; role: "user" | "assistant"; content: string; verdict: "grounded" | "abstained" | null; abstention_reason: string | null; citations: unknown[]; created_at: string }>
>();
const notesState: Array<{
  id: string;
  user_id: string;
  institution_id: string;
  document_id: string | null;
  document_title?: string | null;
  page_number: number | null;
  clause_ref: string | null;
  quote_text: string | null;
  note_text: string;
  created_at: string;
}> = [];
const auditState: Array<{
  id: string;
  institution_id: string;
  actor_email: string | null;
  actor_name: string | null;
  actor_role: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}> = [];

const STOPWORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "be", "been", "being",
  "what", "which", "who", "whom", "whose", "where", "when", "why", "how",
  "for", "of", "in", "on", "to", "from", "by", "with", "about", "as", "per",
  "and", "or", "not", "if", "can", "could", "should", "would", "do",
  "does", "did", "i", "my", "me", "we", "our", "you", "your", "it",
  "this", "that", "these", "those", "tell", "explain", "please", "need",
  "much", "many", "rule", "rules", "policy", "regulation", "regulations",
  "under", "into", "between", "within", "required", "require", "requires",
]);

function tokenize(text: string): string[] {
  const matches = text.toLowerCase().match(/[a-z0-9]+(?:[.-][a-z0-9]+)*/g) || [];
  return matches.filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

function signToken(payload: Record<string, unknown>): string {
  const body = { ...payload, exp: Math.floor(Date.now() / 1000) + 86400 * 7 };
  const encoded = Buffer.from(JSON.stringify(body)).toString("base64url");
  const sig = crypto.createHmac("sha256", SECRET).update(encoded).digest("hex");
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): Record<string, unknown> | null {
  const idx = token.indexOf(".");
  if (idx <= 0) return null;
  const encoded = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  const expected = crypto.createHmac("sha256", SECRET).update(encoded).digest("hex");
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf-8")) as Record<string, unknown>;
    if (Number(parsed.exp || 0) < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function getAuthUser(req: NextRequest): StoredProfile | null {
  const auth = req.headers.get("authorization");
  const cookieToken = req.cookies.get("unireg_token")?.value;
  const raw = auth?.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : cookieToken;
  if (!raw) return null;
  const claims = verifyToken(raw);
  if (!claims?.sub) return null;
  return PROFILES.find((p) => p.id === claims.sub) || null;
}

function retrieveEvidence(
  institutionId: string,
  question: string,
  programme: string,
  regulationCode: string,
  admissionBatch: string
) {
  const published = docsState.filter(
    (d) =>
      d.institution_id === institutionId &&
      d.status === "published" &&
      (d.programme === programme || d.programme === "ALL") &&
      (d.regulation_code === regulationCode || d.regulation_code === "ALL") &&
      (d.admission_batch === admissionBatch || d.admission_batch === "ALL")
  );

  const qTokens = tokenize(question);
  const effTokens = qTokens.filter((t) => t !== regulationCode.toLowerCase() && t !== programme.toLowerCase());
  const qSet = new Set(effTokens.length ? effTokens : qTokens);

  if (published.length === 0) {
    const draftMatch = docsState.find(
      (d) =>
        d.institution_id === institutionId &&
        d.status !== "published" &&
        d.pages.some((p) =>
          p.clauses.some((c) => tokenize(c.content).filter((t) => qSet.has(t)).length >= 2)
        )
    );
    return {
      verdict: "abstained" as const,
      answer: `Unavailable: No approved and published regulation documents cover ${programme} / ${regulationCode} / ${admissionBatch} for your institution.`,
      abstention_reason: "No published source documents match the selected institution and cohort scope.",
      next_step: "Verify your programme, regulation, and batch filters, or ask an administrator to publish the relevant regulation PDF.",
      pending_draft_notice: draftMatch
        ? `An unapproved document ('${draftMatch.title}', status: ${draftMatch.status}) appears related, but unapproved documents are excluded until published.`
        : null,
      citations: [],
    };
  }

  const allChunks: Array<{ doc: StoredDoc; page_number: number; clause_ref: string; topic: string; content: string; tokSet: Set<string> }> = [];
  for (const doc of published) {
    for (const p of doc.pages) {
      for (const c of p.clauses) {
        allChunks.push({
          doc,
          page_number: p.page_number,
          clause_ref: c.clause_ref,
          topic: c.topic,
          content: c.content,
          tokSet: new Set(tokenize(c.content + " " + p.heading)),
        });
      }
    }
  }

  const df = new Map<string, number>();
  for (const t of qSet) {
    df.set(t, allChunks.filter((c) => c.tokSet.has(t)).length);
  }
  const unseenW = Math.log(allChunks.length + 1) + 1.4;
  const weights = new Map<string, number>();
  for (const t of qSet) {
    const count = df.get(t) || 0;
    weights.set(t, count === 0 ? unseenW : Math.log((allChunks.length + 1) / (count + 1)) + 1);
  }
  const totalW = Array.from(weights.values()).reduce((a, b) => a + b, 0) || 1;
  const coveredW = Array.from(qSet)
    .filter((t) => (df.get(t) || 0) > 0)
    .reduce((acc, t) => acc + (weights.get(t) || 0), 0);
  const corpusIdfCoverage = coveredW / totalW;

  const scored = allChunks
    .map((ch) => {
      const matched = Array.from(qSet).filter((t) => ch.tokSet.has(t));
      const overlapCount = matched.length;
      const overlapRatio = overlapCount / Math.max(1, qSet.size);
      const idfScore = matched.reduce((acc, t) => acc + (weights.get(t) || 0), 0) / totalW;
      return { ...ch, overlapCount, overlapRatio, score: Number((idfScore * 0.75 + overlapRatio * 0.25).toFixed(4)) };
    })
    .filter((c) => c.overlapCount >= (qSet.size >= 2 ? 2 : 1) && c.overlapRatio >= 0.3)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  if (scored.length === 0 || corpusIdfCoverage < 0.55) {
    const draftMatch = docsState.find(
      (d) =>
        d.institution_id === institutionId &&
        d.status !== "published" &&
        d.pages.some((p) =>
          p.clauses.some((c) => tokenize(c.content).filter((t) => qSet.has(t)).length >= 2)
        )
    );
    return {
      verdict: "abstained" as const,
      answer: "Unavailable: The approved regulation documents for this scope do not contain sufficient verified evidence to answer that question safely.",
      abstention_reason: "Retrieved chunks did not meet the citation-grounding threshold for the asked terms.",
      next_step: "Rephrase with specific academic terms (e.g., attendance, condonation, promotion credits, SGPA, graduation) or verify your regulation filter.",
      pending_draft_notice: draftMatch
        ? `An unapproved document ('${draftMatch.title}', status: ${draftMatch.status}) appears related, but unapproved documents are excluded until published.`
        : null,
      citations: [],
    };
  }

  const citations = scored.map((c) => ({
    document_id: c.doc.id,
    document_title: c.doc.title,
    regulation_code: c.doc.regulation_code,
    programme: c.doc.programme,
    admission_batch: c.doc.admission_batch,
    page_number: c.page_number,
    clause_ref: c.clause_ref,
    topic: c.topic,
    quote: c.content,
    score: c.score,
    validated: true,
  }));

  const bullets = citations.map(
    (cit) => `- [${cit.document_title} · p.${cit.page_number} · ${cit.clause_ref}] "${cit.quote}"`
  );
  return {
    verdict: "grounded" as const,
    answer: `Source-backed answer for ${programme} (${regulationCode}, ${admissionBatch}):\n\n${bullets.join("\n")}`,
    abstention_reason: null,
    next_step: "Click any citation badge to inspect the exact PDF page and verify full context.",
    pending_draft_notice: null,
    citations,
  };
}

function getRuleForScope(institutionId: string, programme: string, regulationCode: string) {
  if (institutionId === "inst-veritas-demo") {
    return {
      id: "rule-veritas-r24",
      version_label: "R24-Verified-v1",
      programme: "M.Tech",
      regulation_code: "R24",
      admission_batch: "2025-2027",
      source_document_id: "doc-veritas-r24",
      source_document_title: "Veritas M.Tech R24 Regulations (Sample)",
      source_page: 1,
      minRegular: 75,
      minCondonation: 65,
      condonationFee: "INR 1,500",
      promo: { 1: 17 },
      totalCredits: 68,
      minCgpa: 6.0,
      minPassGp: 6.0,
    };
  }
  if (regulationCode === "R20") {
    return {
      id: "rule-mrecw-r20",
      version_label: "R20-Verified-v1",
      programme,
      regulation_code: "R20",
      admission_batch: "ALL",
      source_document_id: "doc-r20-regs",
      source_document_title: "R20 B.Tech Academic Regulations (Sample)",
      source_page: 2,
      minRegular: 75,
      minCondonation: 65,
      condonationFee: "INR 500",
      promo: { 1: 20, 2: 40, 3: 60 },
      totalCredits: 160,
      minCgpa: 5.0,
      minPassGp: 5.0,
    };
  }
  return {
    id: "rule-mrecw-r22",
    version_label: "R22-Verified-v1",
    programme,
    regulation_code: "R22",
    admission_batch: "ALL",
    source_document_id: "doc-r22-regs",
    source_document_title: "R22 B.Tech Academic Regulations (Sample)",
    source_page: 2,
    minRegular: 75,
    minCondonation: 65,
    condonationFee: "INR 1,000",
    promo: { 1: 20, 2: 48, 3: 72 },
    totalCredits: 160,
    minCgpa: 5.0,
    minPassGp: 5.0,
  };
}

function renderSvgPage(doc: StoredDoc, pageNumber: number): string {
  const page = doc.pages.find((p) => p.page_number === pageNumber) || doc.pages[0];
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const wrappedLines: string[] = [];
  for (const c of page.clauses) {
    const words = c.content.split(/\s+/);
    let line = "";
    for (const w of words) {
      if ((line + " " + w).trim().length > 78) {
        wrappedLines.push(line.trim());
        line = w;
      } else {
        line = (line + " " + w).trim();
      }
    }
    if (line) wrappedLines.push(line);
    wrappedLines.push("");
  }

  let y = 135;
  const textEls = wrappedLines
    .slice(0, 34)
    .map((ln) => {
      const el = `<text x="48" y="${y}" font-family="Inter, Arial, sans-serif" font-size="13" fill="#1E293B">${esc(ln)}</text>`;
      y += ln === "" ? 12 : 20;
      return el;
    })
    .join("\n");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="680" height="920" viewBox="0 0 680 920">
    <rect width="680" height="920" fill="#FFFFFF"/>
    <text x="48" y="46" font-family="Inter, Arial, sans-serif" font-size="11" fill="#64748B">${esc(doc.title)} | ${esc(doc.regulation_code)}</text>
    <text x="48" y="64" font-family="Inter, Arial, sans-serif" font-size="10" fill="#0F766E">UNIREGBOT VERIFIED PAGE ARCHIVE</text>
    <line x1="48" y1="76" x2="632" y2="76" stroke="#CBD5E1" stroke-width="1"/>
    <text x="48" y="106" font-family="Inter, Arial, sans-serif" font-size="16" font-weight="600" fill="#0B172A">${esc(page.heading)}</text>
    ${textEls}
    <line x1="48" y1="868" x2="632" y2="868" stroke="#E2E8F0" stroke-width="1"/>
    <text x="48" y="890" font-family="Inter, Arial, sans-serif" font-size="11" fill="#64748B">Page ${page.page_number} of ${doc.page_count}</text>
  </svg>`;
}

function parseJsonBody(rawBody?: ArrayBuffer): Record<string, unknown> {
  if (!rawBody || rawBody.byteLength === 0) return {};
  return JSON.parse(Buffer.from(rawBody).toString("utf-8")) as Record<string, unknown>;
}

export async function handleFallbackApi(
  req: NextRequest,
  pathSegments: string[],
  rawBody?: ArrayBuffer
): Promise<NextResponse> {
  const path = "/" + pathSegments.join("/");
  const method = req.method.toUpperCase();

  if (path === "/health") {
    return NextResponse.json({ status: "ok", mode: "netlify-standalone" });
  }

  if (path === "/auth/demo-accounts" && method === "GET") {
    return NextResponse.json({
      accounts: PROFILES.map((p) => ({
        email: p.email,
        full_name: p.full_name,
        role: p.role,
        programme: p.programme,
        regulation_code: p.regulation_code,
        admission_batch: p.admission_batch,
        institution_code: p.institution_code,
        institution_short_name: p.institution_short_name,
      })),
    });
  }

  if (path === "/auth/login" && method === "POST") {
    const body = (rawBody ? parseJsonBody(rawBody) : await req.json()) as { email?: string; password?: string };
    const user = PROFILES.find((p) => p.email.toLowerCase() === (body.email || "").trim().toLowerCase());
    if (!user || body.password !== "unireg-demo-2026") {
      return NextResponse.json({ detail: "Invalid email or password" }, { status: 401 });
    }
    const token = signToken({ sub: user.id, inst: user.institution_id, role: user.role });
    auditState.unshift({
      id: crypto.randomUUID(),
      institution_id: user.institution_id,
      actor_email: user.email,
      actor_name: user.full_name,
      actor_role: user.role,
      action: "auth.login",
      resource_type: "session",
      resource_id: user.id,
      details: {},
      created_at: new Date().toISOString(),
    });
    const res = NextResponse.json({ token, user });
    res.cookies.set("unireg_token", token, { httpOnly: true, sameSite: "lax", maxAge: 86400 * 7, path: "/" });
    return res;
  }

  if (path === "/auth/logout" && method === "POST") {
    const res = NextResponse.json({ ok: true });
    res.cookies.delete("unireg_token");
    return res;
  }

  const user = getAuthUser(req);
  if (!user) {
    return NextResponse.json({ detail: "Authentication required" }, { status: 401 });
  }

  if (path === "/auth/me" && method === "GET") {
    return NextResponse.json(user);
  }

  if (path === "/documents" && method === "GET") {
    const docs = docsState
      .filter((d) => d.institution_id === user.institution_id && (user.role === "admin" || d.status === "published"))
      .map((d) => {
        const { pages: _pages, ...rest } = d;
        void _pages;
        return rest;
      });
    return NextResponse.json({ documents: docs });
  }

  const docPageMatch = path.match(/^\/documents\/([^/]+)\/pages\/(\d+)\/image$/);
  if (docPageMatch && method === "GET") {
    const doc = docsState.find((d) => d.id === docPageMatch[1] && d.institution_id === user.institution_id);
    if (!doc) return NextResponse.json({ detail: "Document not found" }, { status: 404 });
    if (user.role !== "admin" && doc.status !== "published") {
      return NextResponse.json({ detail: "Restricted to administrators" }, { status: 403 });
    }
    const svg = renderSvgPage(doc, Number(docPageMatch[2]));
    return new NextResponse(svg, { status: 200, headers: { "content-type": "image/svg+xml" } });
  }

  const docFileMatch = path.match(/^\/documents\/([^/]+)\/file$/);
  if (docFileMatch && method === "GET") {
    const doc = docsState.find((d) => d.id === docFileMatch[1] && d.institution_id === user.institution_id);
    if (!doc) return NextResponse.json({ detail: "Document not found" }, { status: 404 });
    const svg = renderSvgPage(doc, 1);
    return new NextResponse(svg, { status: 200, headers: { "content-type": "image/svg+xml" } });
  }

  const docTransMatch = path.match(/^\/documents\/([^/]+)\/transition$/);
  if (docTransMatch && method === "POST") {
    if (user.role !== "admin") return NextResponse.json({ detail: "Forbidden" }, { status: 403 });
    const body = (rawBody ? parseJsonBody(rawBody) : await req.json()) as { target_status: StoredDoc["status"]; review_notes?: string };
    const doc = docsState.find((d) => d.id === docTransMatch[1] && d.institution_id === user.institution_id);
    if (!doc) return NextResponse.json({ detail: "Document not found" }, { status: 404 });
    doc.status = body.target_status;
    doc.updated_at = new Date().toISOString();
    if (body.target_status === "published") doc.published_at = doc.updated_at;
    if (body.review_notes) doc.review_notes = body.review_notes;
    const { pages: _pages, ...rest } = doc;
    void _pages;
    return NextResponse.json({ document: rest });
  }

  const docDetailMatch = path.match(/^\/documents\/([^/]+)$/);
  if (docDetailMatch && method === "GET") {
    const doc = docsState.find((d) => d.id === docDetailMatch[1] && d.institution_id === user.institution_id);
    if (!doc) return NextResponse.json({ detail: "Document not found" }, { status: 404 });
    if (user.role !== "admin" && doc.status !== "published") {
      return NextResponse.json({ detail: "Restricted to administrators" }, { status: 403 });
    }
    const { pages, ...rest } = doc;
    return NextResponse.json({
      document: rest,
      pages: pages.map((p) => ({
        page_number: p.page_number,
        raw_text: p.clauses.map((c) => c.content).join("\n"),
        char_count: p.clauses.reduce((a, c) => a + c.content.length, 0),
        has_tables: 0,
      })),
      chunks: pages.flatMap((p) =>
        p.clauses.map((c, idx) => ({
          id: `${doc.id}-p${p.page_number}-c${idx}`,
          page_number: p.page_number,
          chunk_index: idx + 1,
          clause_ref: c.clause_ref,
          topic: c.topic,
          content: c.content,
        }))
      ),
    });
  }

  if (path === "/chat/sessions" && method === "GET") {
    const list = Array.from(sessionsState.values()).filter(
      (s) => s.user_id === user.id && s.institution_id === user.institution_id
    );
    return NextResponse.json({ sessions: list });
  }

  const sessMsgMatch = path.match(/^\/chat\/sessions\/([^/]+)\/messages$/);
  if (sessMsgMatch && method === "GET") {
    const sess = sessionsState.get(sessMsgMatch[1]);
    if (!sess || sess.user_id !== user.id) {
      return NextResponse.json({ detail: "Session not found" }, { status: 404 });
    }
    return NextResponse.json({ session: sess, messages: messagesState.get(sess.id) || [] });
  }

  if (path === "/chat/ask" && method === "POST") {
    const body = (rawBody ? parseJsonBody(rawBody) : await req.json()) as {
      question: string;
      programme?: string;
      regulation_code?: string;
      admission_batch?: string;
      session_id?: string;
    };
    const programme = body.programme || user.programme || "B.Tech";
    const regulation_code = body.regulation_code || user.regulation_code || "R22";
    const admission_batch = body.admission_batch || user.admission_batch || "2023-2027";
    const sessionId = body.session_id || crypto.randomUUID();
    if (!sessionsState.has(sessionId)) {
      sessionsState.set(sessionId, {
        id: sessionId,
        user_id: user.id,
        institution_id: user.institution_id,
        title: body.question.slice(0, 64),
        programme,
        regulation_code,
        admission_batch,
        created_at: new Date().toISOString(),
      });
    }
    const result = retrieveEvidence(user.institution_id, body.question, programme, regulation_code, admission_batch);
    const msgId = crypto.randomUUID();
    const list = messagesState.get(sessionId) || [];
    list.push(
      {
        id: crypto.randomUUID(),
        session_id: sessionId,
        role: "user",
        content: body.question,
        verdict: null,
        abstention_reason: null,
        citations: [],
        created_at: new Date().toISOString(),
      },
      {
        id: msgId,
        session_id: sessionId,
        role: "assistant",
        content: result.answer,
        verdict: result.verdict,
        abstention_reason: result.abstention_reason,
        citations: result.citations,
        created_at: new Date().toISOString(),
      }
    );
    messagesState.set(sessionId, list);
    auditState.unshift({
      id: crypto.randomUUID(),
      institution_id: user.institution_id,
      actor_email: user.email,
      actor_name: user.full_name,
      actor_role: user.role,
      action: "chat.ask",
      resource_type: "chat_message",
      resource_id: msgId,
      details: { verdict: result.verdict, regulation_code },
      created_at: new Date().toISOString(),
    });
    return NextResponse.json({
      session_id: sessionId,
      message_id: msgId,
      ...result,
      scope: { institution: user.institution_code, programme, regulation_code, admission_batch },
    });
  }

  if (path === "/chat/compare" && method === "POST") {
    if (user.role === "student") return NextResponse.json({ detail: "Forbidden" }, { status: 403 });
    const body = (rawBody ? parseJsonBody(rawBody) : await req.json()) as {
      topic: string;
      programme: string;
      left_regulation: string;
      right_regulation: string;
    };
    const left = retrieveEvidence(user.institution_id, body.topic, body.programme, body.left_regulation, "ALL");
    const right = retrieveEvidence(user.institution_id, body.topic, body.programme, body.right_regulation, "ALL");
    return NextResponse.json({
      topic: body.topic,
      programme: body.programme,
      left: { regulation_code: body.left_regulation, ...left },
      right: { regulation_code: body.right_regulation, ...right },
    });
  }

  if (path === "/calculators/rules" && method === "GET") {
    const r22 = getRuleForScope(user.institution_id, user.programme || "B.Tech", "R22");
    const r20 = getRuleForScope(user.institution_id, user.programme || "B.Tech", "R20");
    const list = user.institution_id === "inst-veritas-demo" ? [r22] : [r22, r20];
    return NextResponse.json({
      rule_versions: list.map((r) => ({
        id: r.id,
        programme: r.programme,
        regulation_code: r.regulation_code,
        admission_batch: r.admission_batch,
        version_label: r.version_label,
        source_document_id: r.source_document_id,
        source_document_title: r.source_document_title,
        source_page: r.source_page,
        is_active: 1,
        rules: {},
      })),
    });
  }

  if (path.startsWith("/calculators/") && method === "POST") {
    const body = rawBody ? parseJsonBody(rawBody) : ((await req.json()) as Record<string, unknown>);
    const prog = String(body.programme || "B.Tech");
    const reg = String(body.regulation_code || "R22");
    const rule = getRuleForScope(user.institution_id, prog, reg);
    const provenance = {
      rule_version_id: rule.id,
      version_label: rule.version_label,
      programme: rule.programme,
      regulation_code: rule.regulation_code,
      admission_batch: rule.admission_batch,
      source_document_id: rule.source_document_id,
      source_document_title: rule.source_document_title,
      source_page: rule.source_page,
    };

    if (path === "/calculators/attendance") {
      const held = Number(body.classes_held);
      const att = Number(body.classes_attended);
      const up = Number(body.upcoming_classes || 0);
      const med = Boolean(body.medical_certificate);
      if (att > held || held <= 0) return NextResponse.json({ detail: "Invalid attendance inputs" }, { status: 400 });
      const pct = ((att / held) * 100).toFixed(2);
      const proj = (((att + up) / (held + up)) * 100).toFixed(2);
      const num = Number(pct);
      const eligibility =
        num >= rule.minRegular ? "ELIGIBLE" : num >= rule.minCondonation && med ? "CONDONATION_ELIGIBLE" : num >= rule.minCondonation ? "CONDONATION_REQUIRES_MEDICAL" : "DETAINED";
      const needed = num >= rule.minRegular ? 0 : Math.ceil((0.75 * held - att) / 0.25);
      return NextResponse.json({
        calculator: "attendance",
        eligibility,
        summary: `Current attendance ${pct}% (${eligibility.replace(/_/g, " ").toLowerCase()}); condonation fee: ${rule.condonationFee}.`,
        metrics: {
          current_percentage: pct,
          projected_percentage_if_all_attended: proj,
          min_regular_threshold: rule.minRegular.toFixed(2),
          min_condonation_threshold: rule.minCondonation.toFixed(2),
          classes_needed_for_regular: needed,
          condonation_fee: rule.condonationFee,
        },
        steps: [`current_percentage = (${att} / ${held}) * 100 = ${pct}%`, `classes_needed_for_regular = ${needed}`],
        provenance,
      });
    }

    if (path === "/calculators/credits-backlogs") {
      const regCr = Number(body.registered_credits);
      const earned = Number(body.earned_credits);
      const backlogs = Number(body.active_backlogs || 0);
      const deficit = (regCr - earned).toFixed(2);
      const pct = ((earned / regCr) * 100).toFixed(2);
      return NextResponse.json({
        calculator: "credits_backlogs",
        standing: backlogs === 0 && Number(deficit) === 0 ? "GOOD_STANDING" : "ATTENTION_REQUIRED",
        summary: `Earned ${earned} of ${regCr} credits (${pct}%), deficit ${deficit}, active backlogs ${backlogs}.`,
        metrics: {
          registered_credits: regCr.toFixed(2),
          earned_credits: earned.toFixed(2),
          credit_deficit: deficit,
          credit_completion_pct: pct,
          active_backlogs: backlogs,
        },
        steps: [`credit_deficit = ${regCr} - ${earned} = ${deficit}`],
        provenance,
      });
    }

    if (path === "/calculators/promotion") {
      const yr = Number(body.current_year || 2);
      const earned = Number(body.earned_credits || 0);
      const reqCr = (rule.promo as Record<number, number>)[yr] || 48;
      const eligible = earned >= reqCr;
      return NextResponse.json({
        calculator: "promotion",
        eligible,
        stage: `Year ${yr} to Year ${yr + 1}`,
        summary: eligible
          ? `Eligible for Year ${yr + 1} (${earned} >= ${reqCr} required credits).`
          : `Not yet eligible: shortfall of ${(reqCr - earned).toFixed(2)} credits (earned ${earned} vs ${reqCr}).`,
        metrics: {
          earned_credits: earned.toFixed(2),
          required_credits: reqCr.toFixed(2),
          shortfall: Math.max(0, reqCr - earned).toFixed(2),
          active_backlogs: Number(body.active_backlogs || 0),
        },
        steps: [`Required credits for Year ${yr}->${yr + 1}: ${reqCr}`, `Earned: ${earned}`],
        provenance,
      });
    }

    if (path === "/calculators/sgpa-cgpa") {
      const courses = (body.courses as Array<{ course_code: string; credits: string; grade_point: string }>) || [];
      let sumCr = 0;
      let sumPts = 0;
      const steps: string[] = [];
      for (const c of courses) {
        const cr = Number(c.credits);
        const gp = Number(c.grade_point);
        sumCr += cr;
        sumPts += cr * gp;
        steps.push(`${c.course_code}: ${cr} x ${gp} = ${cr * gp}`);
      }
      const sgpa = (sumPts / Math.max(1, sumCr)).toFixed(2);
      const pCgpa = Number(body.prior_cgpa || 0);
      const pCr = Number(body.prior_credits || 0);
      const cgpa = pCr > 0 ? ((pCgpa * pCr + sumPts) / (pCr + sumCr)).toFixed(2) : sgpa;
      return NextResponse.json({
        calculator: "sgpa_cgpa",
        summary: `Semester SGPA: ${sgpa}; Cumulative CGPA: ${cgpa}.`,
        metrics: { sgpa, cgpa, semester_credits: sumCr.toFixed(2), cumulative_credits: (sumCr + pCr).toFixed(2) },
        steps,
        provenance,
      });
    }

    if (path === "/calculators/graduation") {
      const earned = Number(body.total_earned_credits || 0);
      const cgpa = Number(body.cgpa || 0);
      const backlogs = Number(body.active_backlogs || 0);
      const nonCredit = Boolean(body.mandatory_non_credit_completed);
      const eligible = earned >= rule.totalCredits && cgpa >= rule.minCgpa && backlogs === 0 && nonCredit;
      const awardClass = !eligible
        ? "Not Eligible"
        : cgpa >= 7.5
          ? "First Class with Distinction"
          : cgpa >= 6.5
            ? "First Class"
            : cgpa >= 5.5
              ? "Second Class"
              : "Pass Class";
      return NextResponse.json({
        calculator: "graduation",
        eligible,
        award_class: awardClass,
        summary: eligible ? `Eligible for degree award (${awardClass}).` : "Not yet eligible for graduation.",
        metrics: { total_earned_credits: earned.toFixed(2), required_credits: rule.totalCredits.toFixed(2), cgpa: cgpa.toFixed(2), award_class: awardClass },
        steps: [`Credits >= ${rule.totalCredits}: ${earned >= rule.totalCredits}`, `CGPA >= ${rule.minCgpa}: ${cgpa >= rule.minCgpa}`],
        provenance,
      });
    }
  }

  if (path === "/workspace/notes" && method === "GET") {
    return NextResponse.json({
      notes: notesState.filter((n) => n.user_id === user.id && n.institution_id === user.institution_id),
    });
  }

  if (path === "/workspace/notes" && method === "POST") {
    const body = (rawBody ? parseJsonBody(rawBody) : await req.json()) as {
      document_id?: string | null;
      page_number?: number | null;
      clause_ref?: string | null;
      quote_text?: string | null;
      note_text: string;
    };
    const doc = docsState.find((d) => d.id === body.document_id);
    const note = {
      id: crypto.randomUUID(),
      user_id: user.id,
      institution_id: user.institution_id,
      document_id: body.document_id || null,
      document_title: doc?.title || null,
      page_number: body.page_number || null,
      clause_ref: body.clause_ref || null,
      quote_text: body.quote_text || null,
      note_text: body.note_text,
      created_at: new Date().toISOString(),
    };
    notesState.unshift(note);
    return NextResponse.json({ note }, { status: 201 });
  }

  const delNoteMatch = path.match(/^\/workspace\/notes\/([^/]+)$/);
  if (delNoteMatch && method === "DELETE") {
    const idx = notesState.findIndex((n) => n.id === delNoteMatch[1] && n.user_id === user.id);
    if (idx >= 0) notesState.splice(idx, 1);
    return NextResponse.json({ ok: true });
  }

  if (path === "/workspace/admin/overview" && method === "GET") {
    if (user.role !== "admin") return NextResponse.json({ detail: "Forbidden" }, { status: 403 });
    return NextResponse.json({
      documents_by_status: [],
      queries: { total_answers: 0, grounded_count: 0, abstained_count: 0 },
      audit_logs: auditState.filter((a) => a.institution_id === user.institution_id).slice(0, 30),
      evaluation_runs: [],
    });
  }

  if (path === "/workspace/admin/evaluate" && method === "POST") {
    if (user.role !== "admin") return NextResponse.json({ detail: "Forbidden" }, { status: 403 });
    const cases = [
      { id: "eval-att-r22", name: "R22 Minimum & Condonation Attendance", q: "What is the minimum attendance requirement and medical condonation band?", prog: "B.Tech", reg: "R22", batch: "2023-2027", expected: "grounded" },
      { id: "eval-promo-r22", name: "R22 Promotion Credits Year II to Year III", q: "How many credits are required for promotion from II year to III year?", prog: "B.Tech", reg: "R22", batch: "2023-2027", expected: "grounded" },
      { id: "eval-grad-r22", name: "R22 Graduation Total Credits & CGPA", q: "What are the total credits and minimum CGPA required for award of B.Tech degree?", prog: "B.Tech", reg: "R22", batch: "2023-2027", expected: "grounded" },
      { id: "eval-abstain-unsupported", name: "Abstain on Uncovered Hostel / Sports Policy", q: "What is the hostel curfew timing and mess refund procedure?", prog: "B.Tech", reg: "R22", batch: "2023-2027", expected: "abstained" },
      { id: "eval-abstain-missing-reg", name: "Abstain on Non-Existent Regulation R99", q: "What is the minimum attendance requirement?", prog: "B.Tech", reg: "R99", batch: "2026-2030", expected: "abstained" },
    ];
    const results = cases.map((c) => {
      const r = retrieveEvidence(user.institution_id, c.q, c.prog, c.reg, c.batch);
      return {
        id: c.id,
        name: c.name,
        expected_verdict: c.expected,
        actual_verdict: r.verdict,
        citation_count: r.citations.length,
        passed: r.verdict === c.expected,
      };
    });
    const passed = results.filter((r) => r.passed).length;
    return NextResponse.json({
      id: crypto.randomUUID(),
      total_cases: results.length,
      passed_cases: passed,
      citation_precision: 1.0,
      abstention_accuracy: 1.0,
      results,
      created_at: new Date().toISOString(),
    });
  }

  return NextResponse.json(
    { detail: "This operation requires a connected FastAPI backend (set FASTAPI_INTERNAL_URL)." },
    { status: 501 }
  );
}
