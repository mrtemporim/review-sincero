import Link from "next/link";
import SearchBox from "@/components/SearchBox";
import ProductCard from "@/components/ProductCard";
import { TAXONOMY } from "@/lib/categories";
import { listProducts } from "@/lib/catalog";

export const revalidate = 300;

const HOW = [
  [
    "Busque pelo modelo",
    "Informe marca e modelo, como TCL 55P7K, para cruzar os relatos do produto certo.",
  ],
  [
    "Filtramos os comentários",
    "Extraímos relatos de posse e uso real em reviews do YouTube, descartando spam, perguntas e hype.",
  ],
  [
    "Confira a fonte original",
    "Cada ponto apontado exige múltiplos relatos e traz os comentários originais com link direto.",
  ],
];

export default async function Home() {
  const top = await listProducts({ limit: 8 });

  return (
    <>
      <section className="pb-12 pt-4 sm:pb-16 sm:pt-10">
        <p className="inline-flex items-center gap-2 rounded-md border border-line bg-surface px-3 py-1 text-xs font-medium text-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-brand" aria-hidden="true" />
          Relatos reais de quem comprou
        </p>

        <h1 className="mt-5 max-w-3xl text-3xl font-bold leading-[1.1] tracking-tight sm:text-5xl">
          O review elogiou.{" "}
          <span className="text-muted">E quem comprou, o que diz?</span>
        </h1>

        <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted sm:text-lg">
          Veja os problemas recorrentes e os pontos positivos que compradores relatam nos comentários dos reviews, com o trecho original de cada um.
        </p>

        <div className="mt-8 max-w-2xl">
          <SearchBox />
        </div>
      </section>

      {top.length > 0 && (
        <section className="border-t border-line pt-10">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-lg font-bold tracking-tight sm:text-xl">
              Análises recentes
            </h2>
            <span className="text-xs text-muted">Baseado em comentários no YouTube</span>
          </div>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {top.map((p: any) => (
              <ProductCard key={p.slug} p={p} />
            ))}
          </div>
        </section>
      )}

      <section className="mt-14 border-t border-line pt-10">
        <h2 className="text-lg font-bold tracking-tight sm:text-xl">Como funciona</h2>
        <ol className="mt-4 grid gap-3 sm:grid-cols-3">
          {HOW.map(([t, d], i) => (
            <li key={t} className="card p-5">
              <span className="font-mono text-xs font-bold tracking-wider text-brand">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="mt-2.5 text-base font-semibold">{t}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="categorias" className="mt-14 border-t border-line pt-10 scroll-mt-20">
        <h2 className="text-lg font-bold tracking-tight sm:text-xl">Categorias</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {Object.entries(TAXONOMY)
            .filter(([k]) => k !== "outros")
            .map(([k, g]) => (
              <div key={k} className="card p-5">
                <Link
                  href={`/categoria/${k}`}
                  className="text-base font-semibold transition hover:text-brand"
                >
                  {g.name}
                </Link>
                <div className="mt-3 flex flex-wrap gap-2">
                  {Object.entries(g.subs).map(([s, label]) => (
                    <Link
                      key={s}
                      href={`/categoria/${k}/${s}`}
                      className="rounded-md border border-line bg-surface2/70 px-3 py-1 text-xs text-muted transition hover:border-brand/70 hover:text-ink"
                    >
                      {label}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
        </div>
      </section>
    </>
  );
}