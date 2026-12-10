export type Group = { name: string; icon: string; subs: Record<string, string> };

export const TAXONOMY: Record<string, Group> = {
  eletronicos: { name: "Eletrônicos", icon: "📺", subs: { tvs: "TVs", celulares: "Celulares", notebooks: "Notebooks", fones: "Fones de ouvido", games: "Games e consoles", cameras: "Câmeras" } },
  eletrodomesticos: { name: "Eletrodomésticos", icon: "🏠", subs: { "air-fryers": "Air fryers", geladeiras: "Geladeiras", lavadoras: "Máquinas de lavar", aspiradores: "Aspiradores", cafeteiras: "Cafeteiras", "micro-ondas": "Micro-ondas", "ar-condicionado": "Ar-condicionado" } },
  "casa-moveis": { name: "Casa e móveis", icon: "🛋️", subs: { cadeiras: "Cadeiras", colchoes: "Colchões", ventiladores: "Ventiladores" } },
  "saude-beleza": { name: "Saúde e beleza", icon: "💆", subs: { "cuidados-pessoais": "Cuidados pessoais", fitness: "Fitness" } },
  outros: { name: "Outros", icon: "📦", subs: { outros: "Outros" } },
};

export function validCategory(g: string, s: string) {
  return !!TAXONOMY[g]?.subs[s];
}
export function categoryPairs() {
  return Object.entries(TAXONOMY).flatMap(([g, v]) => Object.keys(v.subs).map(s => `${g}/${s}`)).join(", ");
}
