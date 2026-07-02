import { json, requireUser } from './_auth.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'Método não permitido.' });
  try {
    const user = await requireUser(req);
    if (!user) return json(res, 401, { error: 'Não autenticado.' });
    return json(res, 200, {
      user: { id: user.id, name: user.name, email: user.email },
      data: user.data
    });
  } catch (error) {
    return json(res, 500, { error: error.message || 'Erro ao carregar sessão.' });
  }
}
