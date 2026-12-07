alter table public.trackfit_enquiries
  add column if not exists country_code text check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  add column if not exists city text,
  add column if not exists company_name text,
  add column if not exists customer_type text,
  add column if not exists service_requested text,
  add column if not exists source_tool text,
  add column if not exists structured_plan jsonb,
  add column if not exists consent_at timestamptz,
  add column if not exists regional_partner text,
  add column if not exists submission_fingerprint text,
  add column if not exists dedupe_key text,
  add column if not exists internal_mail_id text,
  add column if not exists acknowledgement_mail_id text,
  add column if not exists mail_status text check (mail_status is null or mail_status in ('pending','accepted','retry','manual_review')),
  add column if not exists mail_attempted_at timestamptz;

alter table public.trackfit_enquiries drop constraint if exists trackfit_enquiries_status_check;
alter table public.trackfit_enquiries add constraint trackfit_enquiries_status_check check (status in (
  'new','contacted','awaiting_photos','survey_booked','quote_preparing','quote_sent','won','lost','completed',
  'under_review','awaiting_measurements','awaiting_supplier','partner_assigned','quotation_prepared','quotation_sent','accepted','closed'
));

create unique index if not exists trackfit_enquiries_dedupe_idx on public.trackfit_enquiries(dedupe_key) where dedupe_key is not null;
create index if not exists trackfit_enquiries_country_tool_idx on public.trackfit_enquiries(country_code, source_tool);
create index if not exists trackfit_enquiries_mail_pending_idx on public.trackfit_enquiries(created_at)
  where mail_status in ('pending','retry');

create table if not exists public.trackfit_enquiry_rate (
  bucket text not null,
  starts_at timestamptz not null,
  hits integer not null default 1,
  primary key (bucket, starts_at)
);
alter table public.trackfit_enquiry_rate enable row level security;
revoke all on public.trackfit_enquiry_rate from public, anon, authenticated;
grant select, insert, update, delete on public.trackfit_enquiry_rate to service_role;

create or replace function public.trackfit_admit_enquiry(p_bucket text, p_limit integer)
returns boolean language sql security invoker set search_path = '' as $$
  insert into public.trackfit_enquiry_rate as counters (bucket, starts_at)
  values (p_bucket, date_trunc('hour', now()))
  on conflict (bucket, starts_at) do update set hits = counters.hits + 1
  returning hits <= p_limit;
$$;
revoke all on function public.trackfit_admit_enquiry(text,integer) from public, anon, authenticated;
grant execute on function public.trackfit_admit_enquiry(text,integer) to service_role;

create table if not exists public.trackfit_enquiry_events (
  event_date date not null default current_date,
  source text not null check (source in ('website','chatgpt','uk')),
  tool text not null,
  country text not null default '',
  customer_type text not null default '',
  service text not null default '',
  event text not null check (event in ('started','reviewed','submitted','failed','converted')),
  hits integer not null default 1,
  primary key (event_date, source, tool, country, customer_type, service, event)
);
alter table public.trackfit_enquiry_events enable row level security;
revoke all on public.trackfit_enquiry_events from public, anon, authenticated;
grant select on public.trackfit_enquiry_events to authenticated;
grant select, insert, update, delete on public.trackfit_enquiry_events to service_role;
create policy "TrackFit admins read enquiry totals" on public.trackfit_enquiry_events
  for select to authenticated using (public.is_trackfit_admin());

create or replace function public.trackfit_count_enquiry_event(
  p_source text, p_tool text, p_country text, p_customer_type text, p_service text, p_event text
) returns void language sql security invoker set search_path = '' as $$
  insert into public.trackfit_enquiry_events as totals (source, tool, country, customer_type, service, event)
  values (p_source, p_tool, p_country, p_customer_type, p_service, p_event)
  on conflict (event_date, source, tool, country, customer_type, service, event) do update set hits = totals.hits + 1;
$$;
revoke all on function public.trackfit_count_enquiry_event(text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.trackfit_count_enquiry_event(text,text,text,text,text,text) to service_role;

create or replace function public.trackfit_enquiry_overview()
returns table (country text, tool text, source text, event text, total bigint)
language sql stable security invoker set search_path = '' as $$
  select e.country, e.tool, e.source, e.event, sum(e.hits)
  from public.trackfit_enquiry_events e
  where e.event_date >= current_date - 90 and public.is_trackfit_admin()
  group by e.country,e.tool,e.source,e.event
  order by sum(e.hits) desc, e.country,e.tool,e.source,e.event
  limit 300;
$$;
revoke all on function public.trackfit_enquiry_overview() from public, anon;
grant execute on function public.trackfit_enquiry_overview() to authenticated;
