import { neon } from '@neondatabase/serverless';

type SqlClient = ReturnType<typeof neon>;

let sqlClient: SqlClient | null = null;
let schemaReady = false;

export function getSql(): SqlClient {
  if (sqlClient) return sqlClient;
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not set');
  }
  sqlClient = neon(databaseUrl);
  return sqlClient;
}

export async function ensureSchema(): Promise<void> {
  if (schemaReady) return;
  const sql = getSql();
  await sql(`
    CREATE TABLE IF NOT EXISTS chat_messages (
      id BIGSERIAL PRIMARY KEY,
      session_id TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('system','user','assistant')),
      content TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await sql(`
    CREATE INDEX IF NOT EXISTS idx_chat_messages_session_created
      ON chat_messages (session_id, created_at DESC)
  `);
  schemaReady = true;
}

export type ChatRole = 'system' | 'user' | 'assistant';

export async function insertMessage(params: {
  sessionId: string;
  role: ChatRole;
  content: string;
}): Promise<void> {
  const sql = getSql();
  await sql(
    `INSERT INTO chat_messages (session_id, role, content) VALUES ($1, $2, $3)`,
    [params.sessionId, params.role, params.content]
  );
}

export type ChatMessageRow = {
  role: ChatRole;
  content: string;
  created_at: string;
};

export async function getMessagesBySession(params: {
  sessionId: string;
  limit?: number;
}): Promise<ChatMessageRow[]> {
  const sql = getSql();
  const limit = params.limit ?? 200;
  const rows = await sql<ChatMessageRow>(
    `SELECT role, content, to_char(created_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as created_at
     FROM chat_messages
     WHERE session_id = $1
     ORDER BY created_at ASC
     LIMIT $2`,
    [params.sessionId, limit]
  );
  return rows;
}

export async function deleteMessagesBySession(sessionId: string): Promise<void> {
  const sql = getSql();
  await sql(`DELETE FROM chat_messages WHERE session_id = $1`, [sessionId]);
}
