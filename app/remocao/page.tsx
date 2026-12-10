"use client";
import { useState } from "react";

export default function R() {
  const [done, setDone] = useState(false);
  const [err, setErr] = useState(false);

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErr(false);
    const f = new FormData(e.currentTarget);
    const payload = {
      url: String(f.get("url") ?? ""),
      email: String(f.get("email") ?? ""),
      reason: String(f.get("reason") ?? ""),
    };

    try {
      const r = await fetch("/api/takedown", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!r.ok) throw new Error();
      setDone(true);
    } catch {
      setErr(true);
    }
  }

  if (done) {
    return (
      <div className="card max-w-xl border-l-4 border-l-success p-5">
        <p className="font-semibold">Pedido recebido.</p>
        <p className="mt-1 text-sm text-muted">Vamos analisar e remover em até 7 dias.</p>
      </div>
    );
  }

  return (
    <form onSubmit={send} className="max-w-xl space-y-4">
      <h1 className="text-3xl font-bold tracking-tight">Pedido de remoção</h1>
      <p className="text-muted">Informe o link da página ou do comentário que você quer remover.</p>
      <div>
        <label className="mb-1 block text-sm font-medium" htmlFor="url">Link</label>
        <input id="url" name="url" className="field" required />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium" htmlFor="email">Seu e-mail</label>
        <input id="email" name="email" type="email" className="field" required />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium" htmlFor="reason">Motivo (opcional)</label>
        <textarea id="reason" name="reason" rows={3} className="field" />
      </div>
      {err && <p className="text-sm text-danger" role="alert">Não foi possível enviar. Tente de novo.</p>}
      <button className="btn">Enviar pedido</button>
    </form>
  );
}