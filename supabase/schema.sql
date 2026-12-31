create table public.rv_config (
  id int primary key default 1 check (id = 1),
  pass_hash text, pass_salt text, gemini_key text,
  falhas int not null default 0, bloqueado_ate timestamptz
);
insert into public.rv_config (id) values (1);
create table public.rv_pessoas (
  id uuid primary key default gen_random_uuid(),
  nome text not null, dias int not null default 1 check (dias between 1 and 60),
  pix text, criado_em timestamptz not null default now()
);
create table public.rv_despesas (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  pagador_id uuid not null references public.rv_pessoas(id),
  origem text not null default 'manual' check (origem in ('manual','nota')),
  foto text,
  itens jsonb not null default '[]',
  criado_em timestamptz not null default now()
);
alter table public.rv_config enable row level security;
alter table public.rv_pessoas enable row level security;
alter table public.rv_despesas enable row level security;
revoke all on public.rv_config, public.rv_pessoas, public.rv_despesas from anon, authenticated;
insert into storage.buckets (id, name, public) values ('rv-notas','rv-notas', false) on conflict do nothing;
create table public.rv_quitacoes (
  id uuid primary key default gen_random_uuid(),
  de_id uuid not null references public.rv_pessoas(id) on delete cascade,
  para_id uuid not null references public.rv_pessoas(id) on delete cascade,
  valor int not null check (valor > 0),
  criado_em timestamptz not null default now(),
  check (de_id <> para_id)
);
alter table public.rv_quitacoes enable row level security;
revoke all on public.rv_quitacoes from anon, authenticated;
