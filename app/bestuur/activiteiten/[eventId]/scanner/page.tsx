import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { scannerBlockReason } from "@/lib/event-priority";
import { Scanner } from "@/components/scanner";

export default async function ScannerPage({ params }: { params: Promise<{ eventId: string }> }) {
  const id = Number((await params).eventId);
  if (!Number.isInteger(id)) notFound();
  const event = await db.eventCache.findUnique({ where: { congressusEventId: id } });
  if (!event) notFound();
  const blocked = scannerBlockReason(event);
  const backHref = `/bestuur/activiteiten/${id}`;
  if (blocked) return <main className="page-shell py-8">
    <h1 className="text-3xl font-black">{blocked.title}</h1>
    <p className="mt-3 text-[var(--muted)]">{blocked.detail}</p>
    <a href={backHref} className="button button-secondary mt-5">Terug naar activiteit</a>
  </main>;

  const members = await db.user.findMany({ where: { active: true }, select: { id: true, name: true, memberNumber: true }, orderBy: { name: "asc" } });

  return <main className="sm:mx-auto sm:w-full sm:max-w-4xl sm:px-4 sm:py-9">
    <div className="sm:card sm:p-3"><Scanner eventId={id} eventName={event.name} backHref={backHref} members={members}/></div>
  </main>;
}
