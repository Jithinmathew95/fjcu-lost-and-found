alter table public.categories add column name_zh text;
alter table public.places add column name_zh text;
alter table public.drop_off_points add column name_zh text;
alter table public.drop_off_points
  add column hours_weekly jsonb not null default '[]'::jsonb;

update public.categories set name_zh = case slug
  when 'electronics' then '電子產品'
  when 'bags' then '包包'
  when 'wallets' then '皮夾'
  when 'keys' then '鑰匙'
  when 'id_cards' then '證件／學生證'
  when 'water_bottles' then '水壺'
  when 'umbrellas' then '雨傘'
  when 'clothing' then '衣物'
  when 'books' then '書籍'
  else '其他'
end;

update public.places set name_zh = case name
  when 'Library' then '圖書館'
  when 'Gym' then '體育館'
  when 'Main Gate' then '校門'
  when 'Cafeteria' then '餐廳'
  when 'Chapel' then '聖堂'
  when 'Dormitory' then '宿舍'
  when 'Liberal Arts Building' then '文學院'
  when 'Foreign Languages Building' then '外語學院'
  when 'Science and Engineering Building' then '理工學院'
  when 'Human Ecology Building' then '民生學院'
  when 'Law Building' then '法律學院'
  when 'Social Sciences Building' then '社會科學院'
  when 'Management Building' then '管理學院'
  when 'Medicine Building' then '醫學院'
  when 'Education Building' then '教育學院'
  when 'Communication Building' then '傳播學院'
  when 'Arts Building' then '藝術學院'
  when 'Fashion and Textiles Building' then '織品服裝學院'
  when 'MRT Fu Jen University Station' then '捷運輔大站'
  else '其他'
end;

update public.drop_off_points set name_zh = case sort_order
  when 1 then '學生事務處生活輔導組'
  when 2 then '進修部生活輔導組'
  when 3 then '軍訓室'
  else '網路與資源管理資訊中心'
end;

update public.drop_off_points
set hours_weekly = '[
  {"days":[1,2,3,4,5],"open":"08:00","close":"12:00"},
  {"days":[1,2,3,4,5],"open":"13:00","close":"16:30"}
]'::jsonb
where sort_order = 1;

update public.drop_off_points
set hours_weekly = '[{"days":[1,2,3,4,5],"open":"15:00","close":"22:00"}]'::jsonb
where sort_order = 2;

update public.drop_off_points
set hours_weekly = '[
  {"days":[1,2,3,4,5],"open":"16:30","close":"22:00"},
  {"days":[0,6],"open":"08:00","close":"22:00"}
]'::jsonb
where sort_order = 3;

update public.drop_off_points
set hours_weekly = '[
  {"days":[1,2,3,4,5],"open":"08:00","close":"12:00"},
  {"days":[1,2,3,4,5],"open":"13:00","close":"16:30"}
]'::jsonb
where sort_order = 4;

alter table public.categories alter column name_zh set not null;
alter table public.places alter column name_zh set not null;
alter table public.drop_off_points alter column name_zh set not null;

create table public.notices (
  id bigint generated always as identity primary key,
  title_en text not null,
  title_zh text not null,
  body_en text not null,
  body_zh text not null,
  photo_path text,
  published boolean not null default false,
  created_at timestamptz not null default now()
);

create index notices_published_created_idx on public.notices (published, created_at desc);

alter table public.notices enable row level security;

create policy notices_read on public.notices
  for select to anon, authenticated
  using (published or (select private.is_admin()));

revoke all on public.notices from anon, authenticated;
grant select on public.notices to anon, authenticated;

insert into public.notices (title_en, title_zh, body_en, body_zh, published)
values (
  'This board is a teaching demonstration',
  '本公告欄是教學示範',
  'FJCU Lost & Found is a class project by Jithin Mathew. It is not the official Fu Jen lost and found service. Items posted here are for the demonstration unless a pickup office is actually holding them.',
  '輔大失物招領是 Jithin Mathew 的課程作品，不是輔仁大學官方的失物招領服務。除非拾物處確實保管該物品，否則這裡的刊登只供示範。',
  true
);

create or replace function public.board_stats()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'waiting', (
      select count(*)::integer
      from public.items
      where kind = 'found'
        and status = 'open'
    ),
    'returned_this_month', (
      select count(*)::integer
      from public.claims
      where status = 'collected'
        and reviewed_at >= (date_trunc('month', now() at time zone 'Asia/Taipei') at time zone 'Asia/Taipei')
    ),
    'avg_days_to_return', (
      select round(avg((c.reviewed_at at time zone 'Asia/Taipei')::date - i.happened_on))::integer
      from public.claims c
      join public.items i on i.id = c.item_id
      where c.status = 'collected'
    ),
    'offices', (select count(*)::integer from public.drop_off_points)
  );
$$;

revoke all on function public.board_stats() from public;
grant execute on function public.board_stats() to anon, authenticated;
