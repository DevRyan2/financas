import bcrypt from 'bcryptjs';
import { migrate, getSql } from '../_db.js';
import { json, readBody, setSession } from '../_auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Método não permitido.' });
  try {
    await migrate();
    const { email = '', password = '' } = await readBody(req);
    const normalizedEmail = String(email).trim().toLowerCase();
    const sql = getSql();
    const [user] = await sql`
      select id, name, email, password_hash, data
      from users
      where email = ${normalizedEmail}
      limit 1
    `;
    if (!user) return json(res, 401, { error: 'Conta não encontrada.' });
    const ok = await bcrypt.compare(String(password), user.password_hash);
    if (!ok) return json(res, 401, { error: 'Senha incorreta.' });
    setSession(res, user);
    return json(res, 200, { user: { id: user.id, name: user.name, email: user.email }, data: user.data });
  } catch (error) {
    return json(res, 500, { error: error.message || 'Erro ao entrar.' });
  }
}
