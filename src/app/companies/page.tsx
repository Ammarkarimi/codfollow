import type { Metadata } from "next";
import { CompanyDirectory } from "@/components/companies/CompanyDirectory";
import { PageHeader } from "@/components/ui";
import { getDirectory } from "@/lib/companies";

export const metadata: Metadata = {
  title: "Company-wise problems",
  description: "Interview problems grouped by company, from GeeksforGeeks' public lists, with LeetCode's company tags linked out. Track your progress per company.",
};

export default async function CompaniesPage() {
  const dir = await getDirectory().catch((e: Error) => e);
  if (dir instanceof Error)
    return (
      <div>
        <PageHeader title="Company-wise problems" />
        <div className="card p-8 text-center text-sm text-ink-2">{dir.message}. Please try again in a minute.</div>
      </div>
    );
  return <CompanyDirectory companies={dir.companies} failed={dir.failed} />;
}
