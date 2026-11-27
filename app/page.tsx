import { LockKeyhole } from "lucide-react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { Logo } from "@/components/logo";
import { isDemo } from "@/lib/env";

const messages: Record<string, string> = {
  "ongeldige-state": "Deze inlogpoging is verlopen of ongeldig. Probeer opnieuw in te loggen.",
  "toegang-geweigerd": "Congressus heeft geen toestemming gegeven. Je kunt het opnieuw proberen.",
  "inactief-lid": "Je Congressus-lidmaatschap is niet actief. Neem contact op met het bestuur als dit niet klopt.",
  "account-koppeling": "Je Congressus-account kon niet eenduidig aan het ledenbestand worden gekoppeld. Neem contact op met het bestuur.",
  "ledenservice-onbeschikbaar": "Het ledenbestand van Congressus is tijdelijk niet bereikbaar. Probeer het later opnieuw.",
  "account-opslaan-mislukt": "Je account is geverifieerd, maar kon niet worden opgeslagen. Probeer het later opnieuw.",
  "sessie-mislukt": "Inloggen is gelukt, maar de veilige sessie kon niet worden gestart. Probeer opnieuw.",
  "authenticatie-mislukt": "Congressus kon de inlogpoging niet afronden. Probeer het opnieuw of neem contact op met het bestuur.",
  "configuratie": "Inloggen is tijdelijk niet beschikbaar door een configuratieprobleem.",
  "voer-seed-uit": "De demo-accounts zijn nog niet aangemaakt. Voer eerst de demo-seed uit."
};

export default async function Home({ searchParams }: { searchParams: Promise<{ fout?: string }> }) {
  const session = await getSession();
  if (session) redirect("/dashboard");
  const errorMessage = messages[(await searchParams).fout ?? ""];

  return <main className="page-shell min-h-screen">
    <header className="py-5 sm:py-7"><Logo/></header>
    <section className="max-w-xl pb-12 pt-8 sm:pt-16">
      <p className="eyebrow mb-4">Aanwezigheidsregistratie</p>
      <h1 className="text-4xl font-black leading-tight text-[var(--ink)] sm:text-5xl">Je persoonlijke <span className="whitespace-nowrap">QR-code</span></h1>
      <p className="mt-4 text-lg leading-relaxed text-[var(--muted)]">Log in met Congressus en toon je QR-code bij binnenkomst. Je code vernieuwt automatisch.</p>
      {errorMessage && <div role="alert" className="mt-6 rounded-xl bg-[var(--danger-soft)] p-4 font-semibold text-[var(--danger)]">{errorMessage}</div>}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <a className="button" href="/api/auth/login"><LockKeyhole size={18} aria-hidden="true"/>Inloggen met Congressus</a>
        {isDemo() && <a className="button button-secondary" href="/api/auth/demo?role=member">Demo bekijken</a>}
      </div>
      {isDemo() && <p className="mt-4 text-sm font-semibold text-[var(--warning)]">Demo-modus actief · fictieve gegevens.</p>}
    </section>
  </main>;
}
