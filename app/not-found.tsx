import Link from "next/link";
import { Logo } from "@/components/logo";

export default function NotFound() {
  return <main className="page-shell min-h-screen">
    <header className="py-5 sm:py-7"><Logo/></header>
    <section className="max-w-xl pb-12 pt-8 sm:pt-16">
      <h1 className="text-4xl font-black text-[var(--ink)] sm:text-5xl">Pagina niet gevonden</h1>
      <p className="mt-4 text-lg text-[var(--muted)]">Deze pagina is niet beschikbaar. Ga via de startpagina verder.</p>
      <Link href="/" className="button mt-6">Naar de startpagina</Link>
    </section>
  </main>;
}
