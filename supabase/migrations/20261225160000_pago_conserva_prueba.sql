-- Pagar durante la prueba conserva los días que quedan: el período pagado empieza cuando termina la prueba.
-- Cambia solo esa expresión en las funciones que ya existen, sin tocar el resto. Se puede ejecutar más de una vez.
-- Si una función no tiene la expresión esperada, se detiene y no cambia nada.
do $migracion$
declare
  r record;
  v_def text;
begin
  for r in select * from (values
    ('_aplicar_cobro_plan',
     'greatest(now(), coalesce(sub.current_period_end, now()))',
     'greatest(now(), sub.current_period_end, case when sub.status = ''prueba'' then sub.trial_ends_at end)',
     true),
    -- Paquetes comprados en Roomia Club: nunca terminan antes que la prueba
    ('pms_paquete',
     'greatest(current_period_end,p_fin)',
     'greatest(current_period_end, p_fin, case when status = ''prueba'' then trial_ends_at end)',
     false)
  ) as t(funcion, antes, despues, obligatoria) loop
    select pg_get_functiondef(p.oid) into v_def
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = r.funcion;

    if v_def is null then
      if r.obligatoria then raise exception 'No existe la función %', r.funcion; end if;
      raise notice '% no existe en esta base: se omite', r.funcion;
    elsif position(r.despues in v_def) > 0 then
      raise notice '% ya estaba corregida', r.funcion;
    elsif position(r.antes in v_def) = 0 then
      raise exception 'La función % es distinta a la esperada. No se cambió nada.', r.funcion;
    else
      execute replace(v_def, r.antes, r.despues);
    end if;
  end loop;
end
$migracion$;
