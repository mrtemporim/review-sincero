const BASE = "https://www.googleapis.com/youtube/v3";
const key = () => process.env.YOUTUBE_API_KEY!;

const SPECULATION_RE =
  /\b(rumor|rumores|leak|leaks|vazamento|vazamentos|concept|conceito|render|renders|unreleased|o que esperar|quando lan[çc]a|data de lan[çc]amento|previs[ãa]o|especula[çc][ãa]o|tudo o que sabemos)\b/i;

const REAL_REVIEW_RE =
  /\b(review|resenha|an[áa]lise|unboxing|vale a pena|compensa|testei|usei|dias de uso|meses de uso|primeiras impress[õo]es|hands[\s-]?on|camera test|teste de c[âa]mera|bateria|comparativo|contratipo|fixa[çc][ãa]o|proje[çc][ãa]o|opini[ãa]o)\b/i;

export async function searchVideos(name: string, max = 6) {
  const p = new URLSearchParams({
    part: "snippet",
    q: `${name} review OR resenha`,
    type: "video",
    maxResults: "15",
    regionCode: "BR",
    relevanceLanguage: "pt",
    key: key(),
  });
  const r = await fetch(`${BASE}/search?${p}`);
  if (!r.ok) throw new Error("youtube search " + r.status);
  const j = await r.json();
  const items = (j.items ?? []).filter((i: any) => {
    const title = String(i.snippet?.title ?? "");
    return !SPECULATION_RE.test(title);
  });

  const preferred = items.filter((i: any) => REAL_REVIEW_RE.test(String(i.snippet?.title ?? "")));
  const chosen = preferred.length >= 2 ? preferred : items;

  return chosen.slice(0, max).map((i: any) => ({
    id: i.id.videoId as string,
    title: i.snippet.title as string,
    channel: i.snippet.channelTitle as string,
    thumb: (i.snippet.thumbnails?.medium?.url ?? "") as string,
  }));
}

export async function fetchComments(videoId: string, pages = 2) {
  const out: { id: string; videoId: string; text: string }[] = [];
  let token = "";
  for (let i = 0; i < pages; i++) {
    const p = new URLSearchParams({
      part: "snippet",
      videoId,
      order: "relevance",
      maxResults: "100",
      textFormat: "plainText",
      key: key(),
    });
    if (token) p.set("pageToken", token);
    const r = await fetch(`${BASE}/commentThreads?${p}`);
    if (!r.ok) break;
    const j = await r.json();
    for (const it of j.items ?? []) {
      const s = it.snippet.topLevelComment.snippet;
      out.push({ id: it.snippet.topLevelComment.id, videoId, text: s.textDisplay });
    }
    token = j.nextPageToken;
    if (!token) break;
  }
  return out;
}

export const deepLink = (videoId: string, commentId: string) =>
  `https://www.youtube.com/watch?v=${videoId}&lc=${commentId}`;

export function prefilter(cs: { id: string; videoId: string; text: string }[]) {
  const seen = new Set<string>();
  return cs.filter((c) => {
    const t = c.text.trim();
    if (t.length < 35 || /https?:\/\//i.test(t)) return false;
    if (!/[a-zA-ZÀ-ú]{3,}/.test(t)) return false;
    const k = t.toLowerCase().slice(0, 80);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}