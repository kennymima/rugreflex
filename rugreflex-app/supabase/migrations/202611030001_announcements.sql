create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null,
  type text not null default 'product_update'
    check (type in ('product_update', 'new_feature', 'maintenance', 'important_notice')),
  status text not null default 'draft'
    check (status in ('draft', 'published', 'archived')),
  pinned boolean not null default false,
  publish_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index announcements_publication_idx
  on public.announcements (status, publish_at);

alter table public.announcements enable row level security;
