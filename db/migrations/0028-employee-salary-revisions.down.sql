-- Rollback migrasi 0028: menolak bila masih ada revisi gaji.
do $$
begin
  if exists (select 1 from employee_salary_revisions) then
    raise exception 'Rollback 0028 ditolak: masih ada revisi gaji.';
  end if;
end $$;

drop table if exists employee_salary_revisions;
