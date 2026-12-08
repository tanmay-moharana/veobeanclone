import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ExercisePlayer } from "@/components/player/ExercisePlayer";
import { WritingPlayer } from "@/components/player/WritingPlayer";
import { certs, getCert, getSection } from "@/lib/exam/catalog";
import { toPublicSection } from "@/lib/exam/grade";

// Content is static, so the whole route can be. This also makes an unknown
// section render completely (including notFound()) before the response is
// sent, so it returns a real 404 instead of a 200 App Shell.
export const ensureStatic = "navigation";

export function generateStaticParams() {
  return certs.flatMap((c) => c.sections.map((s) => ({ cert: c.slug, section: s.sectionSlug })));
}

export async function generateMetadata(props: PageProps<"/practice/[cert]/[section]">): Promise<Metadata> {
  const { cert, section } = await props.params;
  const s = getSection(cert, section);
  return s ? { title: `${getCert(cert)?.name} – ${s.title}`, description: s.description } : {};
}

type Params = PageProps<"/practice/[cert]/[section]">["params"];

// The App Shell is shared by every section, so params are read inside
// <Suspense>: a click shows the placeholder at once instead of blocking.
export default function PracticePage(props: PageProps<"/practice/[cert]/[section]">) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:py-12">
      <Suspense fallback={<PracticeSkeleton />}>
        <PracticeContent params={props.params} />
      </Suspense>
    </main>
  );
}

function PracticeSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading section" className="animate-pulse">
      <div className="mb-6 h-4 w-56 rounded bg-border" />
      <div className="mb-3 h-6 w-32 rounded-full bg-primary-soft" />
      <div className="h-9 w-2/3 rounded bg-border" />
      <div className="mt-4 h-4 w-full rounded bg-border" />
      <div className="mt-8 h-64 rounded-xl border border-border bg-surface" />
    </div>
  );
}

async function PracticeContent({ params }: { params: Params }) {
  const { cert: certSlug, section: sectionSlug } = await params;
  const cert = getCert(certSlug);
  const section = getSection(certSlug, sectionSlug);
  if (!cert || !section) notFound();

  const publicSection = toPublicSection(section);

  return (
    <>
      <nav className="mb-6 text-sm text-muted">
        <Link href="/practice" className="hover:text-primary">
          Practice
        </Link>
        {" / "}
        <span>{cert.name}</span>
        {" / "}
        <span className="text-foreground">{section.title}</span>
      </nav>
      <p className="mb-2 inline-block rounded-full bg-primary-soft px-3 py-1 text-xs font-medium text-primary">
        {cert.name} · {section.level}
      </p>
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{section.title}</h1>
      <p className="mt-3 text-muted">{section.description}</p>

      <div className="mt-8">
        {section.mode === "interactive" ? (
          <ExercisePlayer section={publicSection} />
        ) : (
          <WritingPlayer section={publicSection} />
        )}
      </div>
    </>
  );
}
