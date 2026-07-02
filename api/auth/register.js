import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { migrate, getSql } from '../_db.js';
import { json, readBody, setSession } from '../_auth.js';
import { createEmptyData } from '../_data.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Método não permitido.' });
  try {
    await migrate();
    const { name = '', email = '', password = '' } = await readBody(req);
    const normalizedEmail = String(email).trim().toLowerCase();
    if (!normalizedEmail || !password) return json(res, 400, { error: 'Informe e-mail e senha.' });
    if (String(password).length < 4) return json(res, 400, { error: 'Use uma senha com pelo menos 4 caracteres.' });

    const sql = getSql();
    const existing = await sql`select id from users where email = ${normalizedEmail} limit 1`;
    if (existing.length) return json(res, 409, { error: 'Já existe uma conta com esse e-mail.' });

    const user = { id: randomUUID(), name: String(name).trim() || 'Minha conta', email: normalizedEmail };
    const data = createEmptyData(user);
    const passwordHash = await bcrypt.hash(String(password), 12);
    await sql`
      insert into users (id, name, email, password_hash, data)
      values (${user.id}, ${user.name}, ${user.email}, ${passwordHash}, ${sql.json(data)})
    `;
    setSession(res, user);
    return json(res, 201, { user, data });
  } catch (error) {
    return json(res, 500, { error: error.message || 'Erro ao cadastrar.' });
  }
}
