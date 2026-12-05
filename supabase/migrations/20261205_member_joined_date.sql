-- Existing join dates are unknown; do not infer them from account creation.
alter table public.course_members add column if not exists joined_on date;
