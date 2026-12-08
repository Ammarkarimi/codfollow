import Link from "next/link";

export default function CompanyNotFound() {
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <h1 className="text-xl font-semibold">Company not found</h1>
      <p className="mt-2 text-sm text-ink-2">We don&apos;t have a problem list or LeetCode tag for that company.</p>
      <Link className="btn btn-primary mt-5" href="/companies">
        Browse companies
      </Link>
    </div>
  );
}
