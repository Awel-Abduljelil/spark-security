import type { courses } from "./schema.js";

type CourseSeed = typeof courses.$inferInsert;

export const SAMPLE_COURSES: CourseSeed[] = [
  {
    slug: "web-penetration-testing",
    title: "Web Penetration Testing",
    short:
      "Find and exploit common web vulnerabilities in a safe lab, then write a professional report.",
    description:
      "A hands-on course covering how web applications are attacked and defended. Sample content: edit or replace it in Admin > Courses.",
    level: "Intermediate",
    duration: "8 weeks",
    format: "Online, private group with live sessions",
    instructor: "To be announced",
    price: 3000,
    discount: 2200,
    seats: 30,
    status: "draft",
    objectives: JSON.stringify([
      "Map the attack surface of a web application",
      "Test for injection, broken access control, and authentication flaws",
      "Document findings with clear remediation advice",
    ]),
    topics: JSON.stringify([
      "HTTP and web architecture",
      "Recon and enumeration",
      "OWASP Top 10 in practice",
      "Reporting",
    ]),
    prereqs: JSON.stringify([
      "Basic Linux and networking",
      "Comfort with the command line",
    ]),
    audience: JSON.stringify([
      "Students and junior developers moving into security",
    ]),
  },
  {
    slug: "cybersecurity-fundamentals",
    title: "Cybersecurity Fundamentals",
    short:
      "A practical starting point: threats, networks, Linux, and defensive habits.",
    description: "Sample content: edit or replace it in Admin > Courses.",
    level: "Beginner",
    duration: "6 weeks",
    format: "Online, private group",
    instructor: "To be announced",
    price: 1500,
    status: "draft",
    objectives: JSON.stringify([
      "Explain core security concepts",
      "Use the Linux terminal confidently",
    ]),
    topics: JSON.stringify([
      "Threat landscape",
      "Networking basics",
      "Linux essentials",
    ]),
    prereqs: JSON.stringify(["None"]),
    audience: JSON.stringify(["Anyone new to cybersecurity"]),
  },
];
