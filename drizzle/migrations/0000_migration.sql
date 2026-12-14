create table public.fees (
  id text primary key,
  amount_paise integer not null,
  currency text not null default 'INR',
  payee_name text not null,
  upi_vpa text not null,
  purpose text not null,
  refund_policy text not null,
  tax_note text not null default 'Inclusive of applicable taxes',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.applications (
  reference text primary key,
  data jsonb not null,
  applicant_email text,
  status text not null default 'pending_payment',
  fee_id text not null references public.fees(id),
  amount_paise integer not null,
  currency text not null default 'INR',
  gateway_txn_id text,
  receipt_reference text,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.applications (fee_id);
create table public.payment_events (
  id text primary key,
  application_reference text,
  payload jsonb not null,
  received_at timestamptz not null default now()
);
alter table public.fees enable row level security;
alter table public.applications enable row level security;
alter table public.payment_events enable row level security;
grant all on public.fees, public.applications, public.payment_events to service_role;
insert into public.fees (id, amount_paise, payee_name, upi_vpa, purpose, refund_policy)
values ('ev_application_processing_fee_v1', 120000, 'EV Infrastructure Applications', '8999901796@pthdfc',
 'Application review and administrative processing',
 'The processing fee is non-refundable once the application review has started. Duplicate or failed payments are refunded to the original UPI account within 7 working days.');