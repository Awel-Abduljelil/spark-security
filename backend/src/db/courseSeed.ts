import type { cohorts, courses } from "./schema.js";
import type { CourseContentInput } from "../repositories/courseContent.js";

type CourseSeed = typeof courses.$inferInsert;
type CohortSeed = Omit<
  typeof cohorts.$inferInsert,
  "courseId" | "createdAt" | "updatedAt"
>;

export interface SampleCourse {
  course: CourseSeed;
  content: CourseContentInput;
  skills: string[];
  cohort: CohortSeed;
}

export const SAMPLE_COURSES: SampleCourse[] = [
  {
    course: {
      slug: "web-penetration-testing",
      title: "Web Penetration Testing",
      short:
        "Find and exploit common web vulnerabilities in a safe lab, then write a professional report.",
      description:
        "A hands-on course covering how web applications are attacked and defended. Sample content: edit or replace it in Admin > Courses.",
      level: "Intermediate",
      duration: "8 weeks",
      format: "Online, private group with live sessions",
      status: "draft",
      language: "en",
    },
    content: {
      outcomes: [
        "Map the attack surface of a web application",
        "Test for injection, broken access control, and authentication flaws",
        "Document findings with clear remediation advice",
      ],
      weeks: [
        {
          id: "week-1",
          title: "Course topics",
          topics: [
            "HTTP and web architecture",
            "Recon and enumeration",
            "OWASP Top 10 in practice",
            "Reporting",
          ],
        },
      ],
      requirements: [
        "Basic Linux and networking",
        "Comfort with the command line",
      ],
      audience: [
        "Students and junior developers moving into security",
      ],
    },
    skills: ["HTTP", "Recon", "OWASP Top 10", "Reporting"],
    cohort: {
      label: null,
      totalSeats: 30,
      priceEtb: 2200,
      schedule: null,
      isOpen: 1,
    },
  },
  {
    course: {
      slug: "cybersecurity-fundamentals",
      title: "Cybersecurity Fundamentals",
      short:
        "A practical starting point: threats, networks, Linux, and defensive habits.",
      description: "Sample content: edit or replace it in Admin > Courses.",
      level: "Beginner",
      duration: "6 weeks",
      format: "Online, private group",
      status: "draft",
      language: "en",
    },
    content: {
      outcomes: [
        "Explain core security concepts",
        "Use the Linux terminal confidently",
      ],
      weeks: [
        {
          id: "week-1",
          title: "Course topics",
          topics: ["Threat landscape", "Networking basics", "Linux essentials"],
        },
      ],
      requirements: ["None"],
      audience: ["Anyone new to cybersecurity"],
    },
    skills: ["Threat landscape", "Networking", "Linux"],
    cohort: {
      label: null,
      totalSeats: 0,
      priceEtb: 1500,
      schedule: null,
      isOpen: 1,
    },
  },
];
