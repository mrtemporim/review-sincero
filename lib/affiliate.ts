export function affiliateLinks(name: string) {
  const q = encodeURIComponent(name);
  return [
    { store: "Amazon", url: `https://www.amazon.com.br/s?k=${q}&tag=${process.env.AMAZON_TAG ?? ""}` },
    { store: "Mercado Livre", url: `https://lista.mercadolivre.com.br/${q}?matt_tool=${process.env.ML_AFFILIATE_ID ?? ""}` },
    { store: "Shopee", url: `https://shopee.com.br/search?keyword=${q}` },
  ];
}
