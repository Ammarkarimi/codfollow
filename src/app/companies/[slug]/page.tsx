import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CompanyProblems } from "@/components/companies/CompanyProblems";
import { getCompany, getCompanyProblems, relatedCompanies, type CompanyProblem } from "@/lib/companies";

export const maxDuration = 30;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const found = await getCompany(slug.toLowerCase()).catch(() => null);
  if (!found) return { title: "Company not found" };
  const { company } = found;
  return {
    title: `${company.name} interview problems`,
    description: company.gfgCount
      ? `${company.gfgCount} public interview problems asked at ${company.name}, with filters, progress tracking and interview-experience links.`
      : `Interview preparation links for ${company.name}.`,
  };
}

/** All public GeeksforGeeks problems for one company, fetched server-side (every page, cached 24 h). */
export default async function CompanyPage({ params }: Props) {
  const { slug } = await params;
  const found = await getCompany(slug.toLowerCase()).catch(() => null);
  if (!found) notFound();
  let problems: CompanyProblem[] = [];
  let error: string | undefined;
  try {
    problems = await getCompanyProblems(found.company);
  } catch (e) {
    error = `Couldn't load the problem list from GeeksforGeeks just now (${(e as Error).message}). Please try again in a minute.`;
  }
  return <CompanyProblems company={found.company} problems={problems} related={relatedCompanies(problems, found.directory)} error={error} />;
}
