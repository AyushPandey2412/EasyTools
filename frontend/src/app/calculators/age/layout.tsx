import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Age Calculator",
  description: "Calculate your age in years, months, and days from your date of birth.",
  alternates: { canonical: "/calculators/age" },
};

export default function AgeLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
