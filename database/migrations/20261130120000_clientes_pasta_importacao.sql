-- Internal field for the bulk-import folder, kept out of the notes the user sees.
alter table public.clientes add column if not exists pasta_importacao text;

-- Move the old "Importado em massa da pasta: ..." notes into the new field.
update public.clientes
set pasta_importacao = substring(observacoes from '^Importado em massa da pasta: (.*)$'),
    observacoes = null
where observacoes ~ '^Importado em massa da pasta: .*$'
  and pasta_importacao is null;
