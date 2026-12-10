import Link from "next/link";
import { TAXONOMY } from "@/lib/categories";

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
      className="group flex items-center gap-4 rounded-xl border border-line bg-surface p-3.5 transition hover:border-brand/60 hover:bg-surface2/70"
    >
      {p.image_url ? (
        <img
          src={p.image_url}
          alt={p.name}
          loading="lazy"
          className="h-14 w-14 shrink-0 rounded-lg border border-line bg-white object-contain p-1.5"
        />
      ) : (
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-lg border border-line bg-surface2 text-lg font-bold text-ink">
          {p.name?.[0] ?? "?"}
        </span>
      )}

      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold tracking-tight text-ink transition group-hover:text-brand">
          {p.name}
        </span>
        {sub && (
          <span className="mt-0.5 block truncate text-xs text-muted">
            {g!.name} · {sub}
          </span>
        )}
      </span>

      <span
        className="text-sm text-muted transition group-hover:translate-x-0.5 group-hover:text-brand"
        aria-hidden="true"
      >
        →
      </span>
    </Link>
  );
}