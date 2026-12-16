import { SessionLoader } from "@/components/session-loader";
import { Suspense } from "react";
import { WorkspaceShell } from "@/components/workspace-shell";
export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<SessionLoader />}>
      <WorkspaceShell>{children}</WorkspaceShell>
    </Suspense>
  );
}
