# Online (opcional): mercado entre jogadores e ranking semanal

O jogo funciona 100% offline. O modo online fica **desligado** até você configurar um projeto Supabase (o plano grátis basta).

## 1. Criar o projeto
1. Entre em https://supabase.com e crie um projeto.
2. Em **Project Settings → API**, copie a **Project URL** e a chave **anon public**.

## 2. Criar as tabelas
Abra o **SQL Editor** e rode:

```sql
create table market (
  id bigint generated always as identity primary key,
  code text not null check (length(code) < 2000 and code like 'VA1.%'),
  price int not null check (price between 1 and 10000000),
  label text not null check (length(label) <= 60),
  seller text not null check (length(seller) <= 24),
  sold boolean not null default false,
  created_at timestamptz not null default now()
);
create table ranking (
  id bigint generated always as identity primary key,
  week text not null check (week ~ '^\d{4}-S\d{2}$'),
  farm text not null check (length(farm) <= 24),
  score int not null check (score between 0 and 100000000),
  detail text check (length(detail) <= 80),
  created_at timestamptz not null default now()
);

alter table market enable row level security;
alter table ranking enable row level security;

-- qualquer jogador lê e publica; só pode marcar um anúncio como vendido (não apagar nem editar o resto)
create policy "ler mercado" on market for select using (true);
create policy "anunciar" on market for insert with check (sold = false);
create policy "comprar" on market for update using (sold = false) with check (sold = true);
create policy "ler ranking" on ranking for select using (true);
create policy "enviar ranking" on ranking for insert with check (true);
```

## 3. Ligar no jogo
☰ Menu → 🌐 Online → cole a URL e a chave anon → 💾 Salvar.

## Limites (leia)
- A chave **anon** é pública por natureza: qualquer um com ela pode ler e inserir nas tabelas acima (as políticas limitam o que dá para fazer).
- Não há login: o ranking é "de confiança" (dá para trapacear editando o save). Para ranking sério seria preciso Auth + validação no servidor (Edge Function).
- O mercado vende **cópias** (código do animal): quem anuncia não perde o animal e não recebe moedas automaticamente (não há carteira no servidor).
