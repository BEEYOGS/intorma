-- Rollback migrasi 0027: menolak bila masih ada penyesuaian payroll.
do $$
begin
  if exists (select 1 from payroll_adjustments) then
    raise exception 'Rollback 0027 ditolak: masih ada penyesuaian payroll.';
  end if;
end $$;

drop table if exists payroll_adjustments;
