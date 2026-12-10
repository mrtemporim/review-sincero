import Link from "next/link";
import { notFound } from "next/navigation";
import ProductCard from "@/components/ProductCard";
import { TAXONOMY } from "@/lib/categories";
import { listProducts } from "@/lib/catalog";
export const revalidate = 300;

export default async function Page({ params }: { params: Promise<{ group: string; sub: string }> }) {
  const { group, sub } = await params;
  const g = TAXONOMY[group];
  if (!g || !g.subs[sub]) notFound();
  const items = await listProducts({ group, sub });
  return (
    <>
      <nav className="mb-4 text-sm text-muted">
        <Link href="/" className="hover:text-ink">Início</Link> / <Link href={`/categoria/${group}`} className="hover:text-ink">{g.name}</Link> / <span className="text-ink">{g.subs[sub]}</span>
      </nav>
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{g.subs[sub]}</h1>
      <div className="mt-8 grid gap-2 sm:grid-cols-2">{items.map((p: any) => <ProductCard key={p.slug} p={p} />)}</div>
      {items.length === 0 && <p className="mt-6 text-muted">Ainda não há produtos analisados aqui. Busque um modelo na <Link className="text-brand underline" href="/">página inicial</Link>.</p>}
    </>
  );
}
