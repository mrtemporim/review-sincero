import Link from "next/link";
import { notFound } from "next/navigation";
import ProductCard from "@/components/ProductCard";
import { TAXONOMY } from "@/lib/categories";
import { listProducts } from "@/lib/catalog";
export const revalidate = 300;

export default async function Page({ params }: { params: Promise<{ group: string }> }) {
  const { group } = await params;
  const g = TAXONOMY[group];
  if (!g) notFound();
  const items = await listProducts({ group });
  return (
    <>
      <nav className="mb-4 text-sm text-muted"><Link href="/" className="hover:text-ink">Início</Link> / <span className="text-ink">{g.name}</span></nav>
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{g.name}</h1>
      <div className="mt-4 flex flex-wrap gap-2">
        {Object.entries(g.subs).map(([s, label]) => (
          <Link key={s} href={`/categoria/${group}/${s}`} className="rounded-full border border-line bg-surface px-3 py-1 text-sm text-muted hover:border-brand hover:text-brand">{label}</Link>
        ))}
      </div>
      <div className="mt-8 grid gap-2 sm:grid-cols-2">{items.map((p: any) => <ProductCard key={p.slug} p={p} />)}</div>
      {items.length === 0 && <p className="mt-6 text-muted">Ainda não há produtos analisados nesta categoria. Busque um modelo na <Link className="text-brand underline" href="/">página inicial</Link>.</p>}
    </>
  );
}
