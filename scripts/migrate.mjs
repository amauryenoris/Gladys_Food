import { readdirSync, readFileSync } from 'node:fs'
import { runSql } from './management.mjs'

const DIRECTORY = 'supabase/migrations'

await runSql(`create schema if not exists supabase_migrations;
  create table if not exists supabase_migrations.schema_migrations
  (version text primary key, name text, statements text[])`)
const applied = new Set((await runSql('select version from supabase_migrations.schema_migrations')).map((row) => row.version))

for (const file of readdirSync(DIRECTORY).sort()) {
  const [version, ...rest] = file.replace('.sql', '').split('_')
  if (applied.has(version)) continue
  const sql = readFileSync(`${DIRECTORY}/${file}`, 'utf8')
  await runSql(`begin;\n${sql}\n;
    insert into supabase_migrations.schema_migrations (version, name) values ('${version}', '${rest.join('_')}');
    commit;`)
  console.log('aplicada', file)
}
