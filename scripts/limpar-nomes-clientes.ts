/**
 * Cleans client names that came from imported file names (numeric prefix, underscores,
 * "eCNPJ A1 -", trailing CNPJ, password fragment).
 *
 * Dry run by default: prints counts only, never names.
 *   npx tsx --env-file=.env scripts/limpar-nomes-clientes.ts
 *   npx tsx --env-file=.env scripts/limpar-nomes-clientes.ts --aplicar
 *
 * Only updates clientes.nome_razao_social. It does not touch the notice queue: messages
 * already rendered keep the old text until they are rebuilt.
 */
import { createClient } from "@supabase/supabase-js";

import { cleanClientName } from "../src/lib/clientes/name";

const apply = process.argv.includes("--aplicar");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.");

async function main() {
const admin = createClient(url!, key!, { auth: { persistSession: false } });
const rows: { id: string; nome_razao_social: string; cnpj: string }[] = [];
for (let from = 0; ; from += 1000) {
  const { data, error } = await admin.from("clientes").select("id, nome_razao_social, cnpj").order("id").range(from, from + 999);
  if (error) throw new Error(`Falha ao ler clientes: ${error.code}`);
  rows.push(...data);
  if (data.length < 1000) break;
}

const changes = rows
  .map((row) => ({ id: row.id, before: row.nome_razao_social, after: cleanClientName(row.nome_razao_social, row.cnpj) }))
  .filter((row) => row.after.length >= 2 && row.after !== row.before.trim());
const withPassword = changes.filter((row) => /senha/i.test(row.before)).length;

console.log(`Clientes lidos: ${rows.length}`);
console.log(`Nomes a limpar: ${changes.length} (com trecho de senha: ${withPassword})`);

if (!apply) {
  console.log("Simulação. Nada foi gravado. Use --aplicar para gravar.");
} else {
  let ok = 0;
  for (const row of changes) {
    const { error } = await admin.from("clientes").update({ nome_razao_social: row.after }).eq("id", row.id);
    if (!error) ok += 1;
  }
  console.log(`Gravados: ${ok} de ${changes.length}`);
}
}

main().catch((error) => { console.error(error instanceof Error ? error.message : "Falha."); process.exit(1); });
