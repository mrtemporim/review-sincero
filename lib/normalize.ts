export function normalize(q: string) {
  const stop = new Set(["de","da","do","com","para","o","a","e","review","vale","pena"]);
  const t = q.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/air\s*fryer/g, "airfryer").replace(/(\d+)\s*(litros?|l)\b/g, "$1l")
    .replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(w => w && !stop.has(w));
  const key = Array.from(new Set(t)).sort().join(" ");
  return { key, slug: t.join("-").slice(0, 80) };
}
