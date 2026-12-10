import Link from "next/link";
import { TAXONOMY } from "@/lib/categories";
import ProductPlaceholder from "@/components/ProductPlaceholder";

export default function ProductCard({
  p,
}: {
  p: {
    slug: string;
    name: string;
    image_url: string | null;
    category_group: string | null;
    category_sub: string | null;
  };
}) {
  const g = p.category_group ? TAXONOMY[p.category_group] : null;
  const sub = g && p.category_sub ? g.subs[p.category_sub] : null;

  return (
    <Link
      href={`/analise/${p.slug}`}
      className="group flex items-center gap-4 rounded-xl border border-line bg-surface p-3 transition hover:border-brand/60 hover:bg-surface2"
    >
      {p.image_url ? (
        <img
          src={p.image_url}
          alt=""
          loading="lazy"
          className="h-14 w-14 shrink-0 rounded-lg bg-white object-contain p-1"
        />
      ) : (
        <ProductPlaceholder
          group={p.category_group}
          sub={p.category_sub}
          className="grid h-14 w-14 shrink-0 place-items-center rounded-lg border border-line bg-surface2 text-muted"
          iconClassName="h-6 w-6"
        />
      )}

      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{p.name}</span>
        {sub && (
          <span className="text-xs text-muted">
            {g!.name} · {sub}
          </span>
        )}
      </span>

      <span
        className="text-muted transition group-hover:translate-x-0.5 group-hover:text-brand"
        aria-hidden
      >
        →
      </span>
    </Link>
  );
}