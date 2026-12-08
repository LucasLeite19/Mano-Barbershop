-- ============================================================================
-- MANO BARBERSHOP — Schema Seguro (PostgreSQL + Supabase Auth + RLS)
-- ============================================================================
-- Execute este script no SQL Editor do seu projeto no Supabase.
-- Princípios aplicados:
--   1. Zero exposição de dados pessoais (LGPD): visitantes públicos NÃO têm
--      SELECT nas tabelas `appointments`, `clients` ou `admin_users`.
--   2. Autenticação real no painel admin via Supabase Auth (e-mail + senha)
--      + tabela `admin_users` (whitelist de administradores).
--   3. Trava contra agendamentos duplicados (índice UNIQUE parcial).
--   4. Validações no servidor (horário comercial, domingo fechado, limite anti-spam).
-- ============================================================================

-- Extensão para UUIDs
create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. TABELA DE ADMINISTRADORES (Whitelist ligada ao auth.users)
-- ----------------------------------------------------------------------------
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  role text not null default 'admin' check (role in ('owner', 'admin', 'barber')),
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;

-- Função auxiliar para verificar se o usuário autenticado é admin
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = auth.uid()
  );
$$;

-- Apenas admins podem ver a lista de admins
drop policy if exists "Admins read admin_users" on public.admin_users;
create policy "Admins read admin_users"
  on public.admin_users
  for select
  to authenticated
  using (public.is_admin());

-- ----------------------------------------------------------------------------
-- 2. TABELA DE SERVIÇOS (Pública para leitura, editável apenas por admin)
-- ----------------------------------------------------------------------------
create table if not exists public.services (
  id text primary key,
  name text not null,
  description text,
  duration_minutes integer not null check (duration_minutes between 10 and 240),
  price numeric(10, 2) not null check (price >= 0),
  active boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.services enable row level security;

drop policy if exists "Public read active services" on public.services;
create policy "Public read active services"
  on public.services
  for select
  to anon, authenticated
  using (active = true or public.is_admin());

drop policy if exists "Admins manage services" on public.services;
create policy "Admins manage services"
  on public.services
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Serviços iniciais (editáveis depois pelo painel ou SQL)
insert into public.services (id, name, description, duration_minutes, price, sort_order) values
  ('corte-masculino', 'Corte Masculino', 'Corte tradicional ou degradê com acabamento na navalha.', 40, 45.00, 1),
  ('barba-completa', 'Barba Completa na Navalha', 'Modelagem, toalha quente e acabamento na navalha.', 30, 35.00, 2),
  ('combo-corte-barba', 'Combo Corte + Barba', 'Corte masculino completo + barba na navalha.', 60, 70.00, 3),
  ('corte-infantil', 'Corte Infantil', 'Atendimento paciente e cuidadoso para crianças.', 30, 40.00, 4),
  ('pezinho-sobrancelha', 'Pezinho & Sobrancelha', 'Acabamento de contorno e design de sobrancelha na navalha.', 20, 20.00, 5),
  ('pigmentacao-luzes', 'Pigmentação / Luzes', 'Realce de contornos ou luzes sob medida.', 60, 80.00, 6)
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- 3. TABELA DE AGENDAMENTOS E ATENDIMENTOS (Acesso direto SOMENTE admin)
-- ----------------------------------------------------------------------------
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  booking_code text not null unique,
  client_name text not null check (char_length(trim(client_name)) between 2 and 80),
  client_phone text not null check (char_length(regexp_replace(client_phone, '\D', '', 'g')) between 10 and 13),
  notes text check (notes is null or char_length(notes) <= 300),
  service_id text references public.services(id) on update cascade,
  service_name text not null,
  barber_name text not null check (barber_name in ('Ederson Mirapalhete (Mano)', 'Handerson', 'Luis Rosales', 'Sem preferência')),
  booking_date date not null,
  booking_time text not null check (booking_time ~ '^(09|1[0-9]|20):(00|30)$'),
  status text not null default 'pendente' check (status in ('pendente', 'finalizado', 'cancelado', 'falta')),
  payment_method text check (payment_method is null or payment_method in ('Pix', 'Dinheiro', 'Cartão Débito', 'Cartão Crédito')),
  base_price numeric(10, 2) not null check (base_price >= 0),
  final_price numeric(10, 2) not null check (final_price >= 0),
  source text not null default 'online' check (source in ('online', 'manual', 'whatsapp')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Trava no banco contra agendamento duplicado no mesmo horário e barbeiro
create unique index if not exists ux_appointments_active_slot
  on public.appointments (barber_name, booking_date, booking_time)
  where status in ('pendente', 'finalizado');

create index if not exists idx_appointments_date
  on public.appointments (booking_date, booking_time);

create index if not exists idx_appointments_phone
  on public.appointments (client_phone);

alter table public.appointments enable row level security;

-- SOMENTE administradores autenticados podem ler/alterar diretamente a tabela
drop policy if exists "Admins full access appointments" on public.appointments;
create policy "Admins full access appointments"
  on public.appointments
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- 4. TABELA DE BLOQUEIOS MANUAIS DE HORÁRIOS
-- ----------------------------------------------------------------------------
create table if not exists public.blocked_slots (
  id uuid primary key default gen_random_uuid(),
  barber_name text not null check (barber_name in ('Ederson Mirapalhete (Mano)', 'Handerson', 'Luis Rosales', 'Todos')),
  block_date date not null,
  block_time text not null check (block_time ~ '^(09|1[0-9]|20):(00|30)$'),
  reason text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (barber_name, block_date, block_time)
);

alter table public.blocked_slots enable row level security;

drop policy if exists "Admins manage blocked_slots" on public.blocked_slots;
create policy "Admins manage blocked_slots"
  on public.blocked_slots
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- 5. FUNÇÕES RPC PÚBLICAS SEGURAS (Sem vazamento de dados pessoais)
-- ----------------------------------------------------------------------------

-- 5.1 Consultar apenas horários ocupados/bloqueados (NÃO retorna nome nem telefone)
create or replace function public.get_busy_slots(
  p_start_date date,
  p_end_date date
)
returns table (
  booking_date date,
  booking_time text,
  barber_name text,
  slot_type text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    a.booking_date,
    a.booking_time,
    a.barber_name,
    'booked'::text as slot_type
  from public.appointments a
  where a.booking_date between p_start_date and p_end_date
    and a.status in ('pendente', 'finalizado')

  union all

  select
    b.block_date as booking_date,
    b.block_time as booking_time,
    b.barber_name,
    'blocked'::text as slot_type
  from public.blocked_slots b
  where b.block_date between p_start_date and p_end_date;
$$;

grant execute on function public.get_busy_slots(date, date) to anon, authenticated;

-- 5.2 Criar agendamento público com validações no servidor e anti-spam básico
create or replace function public.create_public_booking(
  p_client_name text,
  p_client_phone text,
  p_service_id text,
  p_barber_name text,
  p_booking_date date,
  p_booking_time text,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean_phone text;
  v_service record;
  v_code text;
  v_recent_count integer;
  v_today_br date;
  v_appointment_id uuid;
begin
  -- Data atual no fuso de Brasília/Esteio-RS
  v_today_br := (now() at time zone 'America/Sao_Paulo')::date;

  -- Validação de data (não permite passado, nem mais de 14 dias, nem domingo)
  if p_booking_date < v_today_br or p_booking_date > (v_today_br + 14) then
    raise exception 'Data fora da janela permitida para agendamento online.';
  end if;

  if extract(dow from p_booking_date) = 0 then
    raise exception 'A barbearia não funciona aos domingos.';
  end if;

  -- Limpeza e validação do WhatsApp
  v_clean_phone := regexp_replace(coalesce(p_client_phone, ''), '\D', '', 'g');
  if char_length(v_clean_phone) < 10 or char_length(v_clean_phone) > 13 then
    raise exception 'Informe um número de WhatsApp válido com DDD.';
  end if;

  -- Anti-spam: máximo 3 agendamentos pendentes futuros por telefone
  select count(*) into v_recent_count
  from public.appointments
  where regexp_replace(client_phone, '\D', '', 'g') = v_clean_phone
    and status = 'pendente'
    and booking_date >= v_today_br;

  if v_recent_count >= 3 then
    raise exception 'Limite de agendamentos pendentes atingido para este WhatsApp. Caso precise alterar, fale conosco pelo WhatsApp.';
  end if;

  -- Valida serviço ativo no banco (impede cliente de alterar preço pelo navegador)
  select id, name, price into v_service
  from public.services
  where id = p_service_id and active = true;

  if not found then
    raise exception 'Serviço selecionado inválido ou indisponível.';
  end if;

  -- Verifica se o horário foi bloqueado manualmente pelo barbeiro
  if exists (
    select 1 from public.blocked_slots
    where block_date = p_booking_date
      and block_time = p_booking_time
      and (barber_name = p_barber_name or barber_name = 'Todos')
  ) then
    raise exception 'Este horário não está disponível.';
  end if;

  -- Gera código único de reserva (ex: MANO-4F9A2C)
  v_code := 'MANO-' || upper(substr(encode(gen_random_bytes(3), 'hex'), 1, 6));

  insert into public.appointments (
    booking_code,
    client_name,
    client_phone,
    notes,
    service_id,
    service_name,
    barber_name,
    booking_date,
    booking_time,
    status,
    base_price,
    final_price,
    source
  ) values (
    v_code,
    left(trim(p_client_name), 80),
    v_clean_phone,
    nullif(left(trim(coalesce(p_notes, '')), 300), ''),
    v_service.id,
    v_service.name,
    p_barber_name,
    p_booking_date,
    p_booking_time,
    'pendente',
    v_service.price,
    v_service.price,
    'online'
  )
  returning id into v_appointment_id;

  return jsonb_build_object(
    'id', v_appointment_id,
    'booking_code', v_code,
    'service_name', v_service.name,
    'price', v_service.price,
    'barber_name', p_barber_name,
    'booking_date', p_booking_date,
    'booking_time', p_booking_time,
    'status', 'pendente'
  );
exception
  when unique_violation then
    raise exception 'Este horário acabou de ser reservado por outro cliente. Escolha outro horário.';
end;
$$;

grant execute on function public.create_public_booking(text, text, text, text, date, text, text) to anon, authenticated;

-- 5.3 Consultar reserva específica (exige código + últimos 4 dígitos do WhatsApp)
create or replace function public.lookup_booking(
  p_booking_code text,
  p_phone_last4 text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_row record;
begin
  if char_length(regexp_replace(coalesce(p_phone_last4, ''), '\D', '', 'g')) <> 4 then
    return null;
  end if;

  select
    booking_code,
    service_name,
    barber_name,
    booking_date,
    booking_time,
    status,
    final_price
  into v_row
  from public.appointments
  where upper(booking_code) = upper(trim(p_booking_code))
    and right(regexp_replace(client_phone, '\D', '', 'g'), 4) = regexp_replace(p_phone_last4, '\D', '', 'g')
  limit 1;

  if not found then
    return null;
  end if;

  return to_jsonb(v_row);
end;
$$;

grant execute on function public.lookup_booking(text, text) to anon, authenticated;
