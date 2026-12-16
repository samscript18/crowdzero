import { Suspense } from "react";
import { WorkspaceShell } from "@/components/workspace-shell";
import { SessionLoader } from "@/components/session-loader";
import { notFound, redirect } from "next/navigation";
import { adminAccess } from "@/lib/user-access";
import { AdminWorkspace } from "@/components/admin-workspace";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
export default async function Page({
  params,
}: {
  params: Promise<{ section?: string[] }>;
}) {
  const { section = [] } = await params;
  const name = section[0] || "overview";
  if (
    section.length > 1 ||
    ![
      "overview",
      "users",
      "integrations",
      "health",
      "audit-logs",
      "sync",
      "alerts",
      "publications",
    ].includes(name)
  )
    notFound();
  try {
    await adminAccess();
  } catch {
    redirect("/login");
  }
  return (
    <Suspense fallback={<SessionLoader />}>
      <WorkspaceShell>
        <AdminWorkspace section={name} />
      </WorkspaceShell>
    </Suspense>
  );
}
