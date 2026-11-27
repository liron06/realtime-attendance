import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { Logo } from "@/components/logo";
import { LogoutButton } from "@/components/logout-button";

export default async function BoardLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/");
  if (session.role !== "BOARD") redirect("/dashboard");

  return <>
    <header className="topbar sticky top-0 z-30">
      <nav className="page-shell flex flex-wrap items-center gap-2 py-3 sm:py-4">
        <div className="mr-auto"><Logo href="/bestuur" compactOnMobile/></div>
        <a className="button button-secondary text-sm" href="/dashboard">Mijn QR</a>
        <LogoutButton/>
      </nav>
    </header>
    {children}
  </>;
}
