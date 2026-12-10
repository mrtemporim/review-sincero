# Detector de Publi (MVP)
1. `npm install`
2. Crie projeto no Supabase e rode `supabase/schema.sql` no SQL Editor.
3. Copie `.env.example` para `.env.local` e preencha.
4. `npm run dev`; busque um produto na home.
5. Deploy na Vercel; defina as mesmas variaveis. Os crons em `vercel.json` enviam `Authorization: Bearer $CRON_SECRET` automaticamente.
Pre-analise 10 produtos buscando-os antes de divulgar. Defina sua meta de CTR antes (tabela affiliate_clicks).
