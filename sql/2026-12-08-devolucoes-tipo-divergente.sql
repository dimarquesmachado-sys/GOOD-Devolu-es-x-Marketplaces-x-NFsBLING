-- b822 (V-34, 08/12) — GOOD: "veio um produto diferente da nota" nao gravava.
--
-- A rota da GOOD (server.js, /api/triagem/divergente) grava tipo = 'divergente', e o painel le essa fila; mas a tabela
-- `devolucoes` so aceitava 'aprovado' ou 'problema' (devolucoes_tipo_check, export de producao de 20/11). Resultado:
-- HTTP 500 e NENHUMA linha salva (reproduzido pelo Codex e pelo teste test/postgrest-real-triagem.test.js, com o
-- PostgreSQL 16 e o schema de producao).
--
-- Esta troca so ACRESCENTA 'divergente' a lista: as linhas que ja existem continuam valendo. Se a regra de producao
-- estiver diferente da do export e alguma linha nao couber, o Postgres recusa e o BEGIN/COMMIT desfaz tudo.
-- Rodar UMA vez no SQL Editor do projeto do Devolucoes (sldnshulmhpmyjqrkstq). Rodar de novo nao estraga nada.
-- As tabelas da AMB e da Girassol nao tem essa regra (nada a fazer nelas).
begin;
alter table public.devolucoes drop constraint if exists devolucoes_tipo_check;
alter table public.devolucoes add constraint devolucoes_tipo_check
  check (tipo = any (array['aprovado'::text, 'problema'::text, 'divergente'::text]));
commit;

-- conferencia: tem que aparecer a lista com 'divergente'
select pg_get_constraintdef(oid) as regra from pg_constraint where conname = 'devolucoes_tipo_check';
