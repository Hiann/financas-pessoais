import { randomBytes } from 'node:crypto';
import type { Pool, RowDataPacket } from './connection.ts';
import { migrateUserSchema } from './migrate.ts';

export interface User {
  id: number;
  email: string;
  name: string | null;
  picture: string | null;
  schema: string;
  mcpToken: string | null;
}

const SELECT = 'SELECT id, email, name, picture, schema_name AS schema, mcp_token AS mcpToken FROM app.users';

export function createUsers(pool: Pool, ownerEmail: string) {
  const one = async (where: string, value: unknown) => {
    const [rows] = await pool.query<RowDataPacket[]>(`${SELECT} WHERE ${where} = ? LIMIT 1`, [value]);
    return (rows[0] as User | undefined) ?? null;
  };
  return {
    byId: (id: number) => one('id', id),
    byMcpToken: (token: string) => one('mcp_token', token),

    /**
     * Acha ou cria a pessoa pelo e-mail do Google. O dono (OWNER_EMAIL) fica com os dados que já existem
     * (schema public); cada outra pessoa ganha um schema novo e vazio, só com as categorias padrão.
     */
    async findOrCreate(email: string, name: string | null, picture: string | null): Promise<User> {
      email = email.toLowerCase();
      const found = await one('email', email);
      if (found) {
        await pool.query('UPDATE app.users SET name = ?, picture = ? WHERE id = ?', [name, picture, found.id]);
        return { ...found, name, picture };
      }
      const isOwner = ownerEmail !== '' && email === ownerEmail.toLowerCase();
      const token = randomBytes(24).toString('base64url');
      const [res] = await pool.query<RowDataPacket[]>(
        'INSERT INTO app.users (email, name, picture, schema_name, mcp_token) VALUES (?, ?, ?, ?, ?)',
        [email, name, picture, isOwner ? 'public' : `pending_${randomBytes(6).toString('hex')}`, isOwner ? null : token],
      );
      const id = (res as unknown as { insertId: number }).insertId;
      if (!isOwner) {
        const schema = `u_${id}`;
        await migrateUserSchema(pool, schema, () => {});
        await pool.query('UPDATE app.users SET schema_name = ? WHERE id = ?', [schema, id]);
      }
      return (await one('id', id))!;
    },
  };
}
export type Users = ReturnType<typeof createUsers>;
