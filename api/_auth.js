import jwt from 'jsonwebtoken';
import { parse, serialize } from 'cookie';
import { migrate, getSql } from './_db.js';

const cookieName = 'finance_os_session';

export function json(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

export function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        req.destroy();
        reject(new Error('Payload muito grande.'));
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error('JSON inválido.'));
      }
    });
    req.on('error', reject);
  });
}

export function setSession(res, user) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET não configurado.');
  const token = jwt.sign({ sub: user.id, email: user.email }, secret, { expiresIn: '30d' });
  res.setHeader('Set-Cookie', serialize(cookieName, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 30
  }));
}

export function clearSession(res) {
  res.setHeader('Set-Cookie', serialize(cookieName, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0
  }));
}

export async function requireUser(req) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET não configurado.');
  const cookies = parse(req.headers.cookie || '');
  const token = cookies[cookieName];
  if (!token) return null;
  let payload;
  try {
    payload = jwt.verify(token, secret);
  } catch {
    return null;
  }
  await migrate();
  const sql = getSql();
  const [user] = await sql`
    select id, name, email, data, created_at, updated_at
    from users
    where id = ${payload.sub}
    limit 1
  `;
  return user || null;
}
