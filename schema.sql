create table banks(id uuid primary key default gen_random_uuid(),user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,title text not null,questions jsonb not null default '[]',calls int not null default 0,created_at timestamptz default now());
create table results(id uuid primary key default gen_random_uuid(),user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,bank_id uuid references banks(id) on delete cascade,score int,total int,wrong jsonb,created_at timestamptz default now());
alter table banks enable row level security;alter table results enable row level security;
create policy "own banks" on banks for all using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy "own results" on results for all using(user_id=auth.uid()) with check(user_id=auth.uid());
insert into storage.buckets(id,name,public,file_size_limit) values('uploads','uploads',false,8388608) on conflict do nothing;
create policy "upload to own folder" on storage.objects for insert to authenticated with check(bucket_id='uploads' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "delete own uploads" on storage.objects for delete to authenticated using(bucket_id='uploads' and (storage.foldername(name))[1]=auth.uid()::text);
