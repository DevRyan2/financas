import { getSql } from './_db.js';
import { json, readBody, requireUser } from './_auth.js';

export default async function handler(req, res) {
  try {
    const user = await requireUser(req);
    if (!user) return json(res, 401, { error: 'Não autenticado.' });
    if (req.method === 'GET') return json(res, 200, { data: user.data });
    if (req.method !== 'PUT') return json(res, 405, { error: 'Método não permitido.' });

    const { data } = await readBody(req);
    if (!data || typeof data !== 'object') return json(res, 400, { error: 'Dados inválidos.' });
    const sql = getSql();
    await sql`
      update users
      set data = ${sql.json(data)}, updated_at = now()
      where id = ${user.id}
    `;
    return json(res, 200, { ok: true, data });
  } catch (error) {
    return json(res, 500, { error: error.message || 'Erro ao salvar dados.' });
  }
}
