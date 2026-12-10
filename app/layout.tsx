import "./globals.css";
import Link from "next/link";
import { Inter } from "next/font/google";

const body = Inter({ subsets: ["latin"], variable: "--font-body" });

export const metadata = {
  title: "Detector de Publi",
  description: "O que quem comprou realmente diz nos comentários dos reviews.",
};

export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={body.variable}>
      <body className="min-h-screen bg-bg font-sans text-ink antialiased">
        <header className="sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
            <Link href="/" className="group flex items-center gap-2.5">
              <span className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-surface text-brand transition group-hover:border-brand/60">
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                  <path d="m8.5 11 2 2 3.5-4" />
                </svg>
              </span>
              <span className="text-[15px] font-semibold tracking-tight sm:text-base">
                Detector de <span className="text-brand">Publi</span>
              </span>
            </Link>

            <nav className="flex items-center gap-1 text-sm">
              <Link
                href="/#categorias"
                className="rounded-md px-3 py-1.5 text-muted transition hover:bg-surface hover:text-ink"
              >
                Categorias
              </Link>
              <Link
                href="/"
                className="rounded-md px-3 py-1.5 text-muted transition hover:bg-surface hover:text-ink"
              >
                Nova busca
              </Link>
            </nav>
          </div>
        </header>

        <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">{children}</main>

        <footer className="mt-14 border-t border-line">
          <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p className="max-w-xl">
              Resumos organizados a partir de uma amostra de comentários públicos no YouTube. Não somos afiliados ao YouTube.
            </p>
            <nav className="flex gap-4">
              <Link href="/privacidade" className="transition hover:text-ink">
                Privacidade
              </Link>
              <Link href="/remocao" className="transition hover:text-ink">
                Pedido de remoção
              </Link>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}