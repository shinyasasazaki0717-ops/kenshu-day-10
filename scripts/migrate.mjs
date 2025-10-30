import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { neon } from '@neondatabase/serverless';

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('DATABASE_URL is not set');
    process.exit(1);
  }

  const sql = neon(databaseUrl);
  const filePath = resolve(process.cwd(), 'migrations/001_init.sql');
  const migration = await readFile(filePath, 'utf8');

  // Split by semicolon while preserving simple statements; safe for our file
  const statements = migration
    .split(/;\s*\n/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  console.log(`Applying ${statements.length} statements from migrations/001_init.sql`);
  for (const stmt of statements) {
    await sql(stmt);
  }
  console.log('Migration completed successfully');
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});


