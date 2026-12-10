const fs = require("fs");
const path = require("path");

const SKIP_DIRS = new Set(["node_modules", ".next", ".git", "output", "dist", "build", ".vercel"]);
const SKIP_FILES = new Set([
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "export-code.js",
  "codigo-completo.txt",
  "next-env.d.ts",
]);
const EXTS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".css", ".sql", ".json", ".md", ".mdx"]);
const MAX_FILE_BYTES = 250 * 1024; // 250 KB por arquivo

const out = [];
let fileCount = 0;

function walk(dir) {
  for (const name of fs.readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      if (!SKIP_DIRS.has(name)) walk(full);
    } else {
      if (name.startsWith(".env") || SKIP_FILES.has(name)) continue;
      if (!EXTS.has(path.extname(name))) continue;
      if (stat.size > MAX_FILE_BYTES) continue;

      const rel = path.relative(".", full).split(path.sep).join("/");
      out.push("\n" + "=".repeat(70) + "\nARQUIVO: " + rel + "\n" + "=".repeat(70) + "\n");
      out.push(fs.readFileSync(full, "utf8"));
      fileCount++;
    }
  }
}

walk(".");

let text = out.join("\n");
text = text.replace(/AIza[0-9A-Za-z_\-]{30,}/g, "[CHAVE-REMOVIDA]");
text = text.replace(/eyJ[0-9A-Za-z_\-]{30,}\.[0-9A-Za-z_\-]{10,}\.[0-9A-Za-z_\-]{10,}/g, "[TOKEN-REMOVIDO]");
text = text.replace(/\b(sk|sb)_[0-9A-Za-z_\-]{16,}/g, "[CHAVE-REMOVIDA]");

fs.writeFileSync("codigo-completo.txt", text, "utf8");
console.log(`Pronto! Arquivos incluídos: ${fileCount} | Tamanho: ${Math.round(Buffer.byteLength(text, "utf8") / 1024)} KB`);