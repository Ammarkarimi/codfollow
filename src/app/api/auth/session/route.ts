import { NextResponse, type NextRequest } from "next/server";
import { sessionFrom } from "@/lib/auth/server";
import { authRequired, googleConfig } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const s = await sessionFrom(req);
  return NextResponse.json(
    {
      user: s ? { uid: s.uid, name: s.name, picture: s.picture ?? null } : null,
      authRequired: authRequired(),
      googleConfigured: !!googleConfig(),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
