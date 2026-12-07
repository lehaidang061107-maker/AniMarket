import { readFile } from 'node:fs/promises';

export async function openDatabase(url = process.env.DATABASE_URL) {
  if (!url) throw new Error('Cần cấu hình DATABASE_URL trong .env.');
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: url, max: 3, connectionTimeoutMillis: 5000, statement_timeout: 10000 });
  pool.on('error', error => console.error('PostgreSQL pool:', error.code || 'connection_error'));
  return {
    query: (sql, params) => pool.query(sql, params),
    async transaction(fn) {
      const client = await pool.connect();
      try { await client.query('BEGIN'); const result = await fn(client); await client.query('COMMIT'); return result; }
      catch (error) { await client.query('ROLLBACK'); throw error; }
      finally { client.release(); }
    },
    close: () => pool.end(),
  };
}

export async function migrate(db) {
  await db.transaction(async client => {
    await client.query('SELECT pg_advisory_xact_lock(1620529394)');
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (version integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    await client.query('LOCK TABLE schema_migrations IN EXCLUSIVE MODE');
    for (const [version,file] of [[1,'001_initial.sql'],[2,'002_password_auth.sql'],[3,'003_marketplace.sql'],[4,'004_conversations.sql'],[5,'005_upload_contents.sql']]) {
      const {rows}=await client.query('SELECT version FROM schema_migrations WHERE version=$1',[version]);
      if(!rows.length) {
        await client.query(await readFile(new URL(`../database/migrations/${file}`,import.meta.url),'utf8'));
        await client.query('INSERT INTO schema_migrations(version) VALUES ($1)',[version]);
      }
    }
  });
}
