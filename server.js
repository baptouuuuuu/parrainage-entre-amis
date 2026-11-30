import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const port = Number(process.env.PORT || 3000);
const dataDir = process.env.DATA_DIR || './data';
mkdirSync(dataDir, { recursive: true });
const db = new DatabaseSync(join(dataDir, 'app.sqlite'));
db.exec(`PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, name TEXT NOT NULL, password TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', instagram TEXT NOT NULL DEFAULT '', facebook TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS friendships (id INTEGER PRIMARY KEY, sender INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, receiver INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, status TEXT NOT NULL CHECK(status IN ('pending','accepted')), UNIQUE(sender,receiver));
CREATE TABLE IF NOT EXISTS codes (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, service TEXT NOT NULL, code TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', link TEXT NOT NULL DEFAULT '');`);

const one = (sql, ...args) => db.prepare(sql).get(...args);
const all = (sql, ...args) => db.prepare(sql).all(...args);
const run = (sql, ...args) => db.prepare(sql).run(...args);
const hash = value => createHash('sha256').update(value).digest('hex');
const publicUser = u => ({ id: u.id, username: u.username, name: u.name, phone: u.phone, instagram: u.instagram, facebook: u.facebook });
const passwordHash = password => {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
};
const passwordValid = (password, stored) => {
  const [salt, digest] = stored.split(':');
  return timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(digest, 'hex'));
};
const text = (value, max = 120) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const reply = (res, status, data, headers = {}) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(data));
};
const fail = (res, status, error) => reply(res, status, { error });
const cookie = (value, age) => `session=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${process.env.SECURE_COOKIE === 'true' ? '; Secure' : ''}`;
const newSession = (user, res) => {
  const token = randomBytes(32).toString('hex');
  run('DELETE FROM sessions WHERE expires < ?', Date.now());
  run('INSERT INTO sessions VALUES (?, ?, ?)', hash(token), user.id, Date.now() + 7 * 86400000);
  reply(res, 200, publicUser(user), { 'Set-Cookie': cookie(token, 604800) });
};
const sessionUser = req => {
  const token = /(?:^|;\s*)session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
  return token && one('SELECT users.* FROM users JOIN sessions ON sessions.user_id=users.id WHERE sessions.token=? AND sessions.expires>?', hash(token), Date.now());
};
async function body(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 16384) throw new Error('Requête trop volumineuse.');
  }
  try { return JSON.parse(raw || '{}'); } catch { throw new Error('JSON invalide.'); }
}
const files = { '/': ['index.html', 'text/html'], '/index.html': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'] };
http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self'; script-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
    if (req.method === 'GET' && files[url.pathname]) {
      const [file, type] = files[url.pathname];
      res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` });
      return res.end(readFileSync(join('public', file)));
    }
    if (!url.pathname.startsWith('/api/')) return fail(res, 404, 'Introuvable.');
    if (!['GET', 'POST', 'PUT', 'DELETE'].includes(req.method)) return fail(res, 405, 'Méthode non autorisée.');
    if (req.method !== 'GET') {
      const origin = req.headers.origin;
      if (!origin || new URL(origin).host !== req.headers.host) return fail(res, 403, 'Origine non autorisée.');
    }
    const data = ['POST', 'PUT'].includes(req.method) ? await body(req) : {};
    if (req.method === 'POST' && url.pathname === '/api/register') {
      const username = text(data.username, 30).toLowerCase(), name = text(data.name, 60), password = data.password;
      if (!/^[a-z0-9_]{3,30}$/.test(username) || !name || typeof password !== 'string' || password.length < 10 || password.length > 128) return fail(res, 400, 'Identifiant : 3 à 30 lettres, chiffres ou _ ; mot de passe : 10 caractères minimum.');
      if (one('SELECT id FROM users WHERE username=?', username)) return fail(res, 409, 'Cet identifiant est déjà utilisé.');
      const result = run('INSERT INTO users (username,name,password) VALUES (?,?,?)', username, name, passwordHash(password));
      return newSession(one('SELECT * FROM users WHERE id=?', result.lastInsertRowid), res);
    }
    if (req.method === 'POST' && url.pathname === '/api/login') {
      const user = one('SELECT * FROM users WHERE username=?', text(data.username, 30).toLowerCase());
      if (!user || typeof data.password !== 'string' || data.password.length > 128 || !passwordValid(data.password, user.password)) return fail(res, 401, 'Identifiant ou mot de passe incorrect.');
      return newSession(user, res);
    }
    const user = sessionUser(req);
    if (!user) return fail(res, 401, 'Connectez-vous pour continuer.');
    if (req.method === 'POST' && url.pathname === '/api/logout') {
      const token = /(?:^|;\s*)session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
      run('DELETE FROM sessions WHERE token=?', hash(token));
      return reply(res, 200, {}, { 'Set-Cookie': cookie('', 0) });
    }
    if (req.method === 'GET' && url.pathname === '/api/me') return reply(res, 200, publicUser(user));
    if (req.method === 'PUT' && url.pathname === '/api/me') {
      const name = text(data.name, 60);
      if (!name) return fail(res, 400, 'Le nom est obligatoire.');
      run('UPDATE users SET name=?, phone=?, instagram=?, facebook=? WHERE id=?', name, text(data.phone, 40), text(data.instagram, 100), text(data.facebook, 100), user.id);
      return reply(res, 200, publicUser(one('SELECT * FROM users WHERE id=?', user.id)));
    }
    if (req.method === 'GET' && url.pathname === '/api/friends') {
      const friends = all(`SELECT f.id AS friendship_id, f.status, f.sender, u.id, u.username, u.name, u.phone, u.instagram, u.facebook
        FROM friendships f JOIN users u ON u.id=CASE WHEN f.sender=? THEN f.receiver ELSE f.sender END
        WHERE f.sender=? OR f.receiver=? ORDER BY u.name`, user.id, user.id, user.id)
        .map(f => f.status === 'accepted' ? f : { friendship_id: f.friendship_id, status: f.status, sender: f.sender, id: f.id, username: f.username, name: f.name });
      return reply(res, 200, friends);
    }
    if (req.method === 'POST' && url.pathname === '/api/friends') {
      const target = one('SELECT id FROM users WHERE username=?', text(data.username, 30).toLowerCase());
      if (!target || target.id === user.id) return fail(res, 400, 'Identifiant introuvable ou invalide.');
      if (one('SELECT id FROM friendships WHERE (sender=? AND receiver=?) OR (sender=? AND receiver=?)', user.id, target.id, target.id, user.id)) return fail(res, 409, 'Une invitation ou amitié existe déjà.');
      run('INSERT INTO friendships (sender,receiver,status) VALUES (?,?,?)', user.id, target.id, 'pending');
      return reply(res, 201, {});
    }
    const friendMatch = /^\/api\/friends\/(\d+)$/.exec(url.pathname);
    if (friendMatch) {
      const friendship = one('SELECT * FROM friendships WHERE id=? AND (sender=? OR receiver=?)', Number(friendMatch[1]), user.id, user.id);
      if (!friendship) return fail(res, 404, 'Invitation introuvable.');
      if (req.method === 'PUT' && friendship.receiver === user.id && friendship.status === 'pending') {
        run("UPDATE friendships SET status='accepted' WHERE id=?", friendship.id);
        return reply(res, 200, {});
      }
      if (req.method === 'DELETE') {
        run('DELETE FROM friendships WHERE id=?', friendship.id);
        return reply(res, 200, {});
      }
      return fail(res, 403, 'Action non autorisée.');
    }
    if (req.method === 'GET' && url.pathname === '/api/codes') {
      return reply(res, 200, all(`SELECT c.*, u.name, u.username FROM codes c JOIN users u ON u.id=c.user_id
        WHERE c.user_id=? OR EXISTS (SELECT 1 FROM friendships f WHERE f.status='accepted' AND ((f.sender=? AND f.receiver=c.user_id) OR (f.receiver=? AND f.sender=c.user_id))) ORDER BY c.id DESC`, user.id, user.id, user.id));
    }
    const codeMatch = /^\/api\/codes\/(\d+)$/.exec(url.pathname);
    if ((req.method === 'POST' && url.pathname === '/api/codes') || (req.method === 'PUT' && codeMatch)) {
      const service = text(data.service, 80), code = text(data.code, 120), description = text(data.description, 240), link = text(data.link, 500);
      if (!service || !code) return fail(res, 400, 'Le service et le code sont obligatoires.');
      if (link) {
        try { if (!['http:', 'https:'].includes(new URL(link).protocol)) throw new Error(); } catch { return fail(res, 400, 'Le lien doit commencer par http:// ou https://.'); }
      }
      if (codeMatch) {
        const result = run('UPDATE codes SET service=?,code=?,description=?,link=? WHERE id=? AND user_id=?', service, code, description, link, Number(codeMatch[1]), user.id);
        if (!result.changes) return fail(res, 404, 'Code introuvable.');
      } else run('INSERT INTO codes (user_id,service,code,description,link) VALUES (?,?,?,?,?)', user.id, service, code, description, link);
      return reply(res, 200, {});
    }
    if (req.method === 'DELETE' && codeMatch) {
      if (!run('DELETE FROM codes WHERE id=? AND user_id=?', Number(codeMatch[1]), user.id).changes) return fail(res, 404, 'Code introuvable.');
      return reply(res, 200, {});
    }
    return fail(res, 404, 'Introuvable.');
  } catch (error) {
    console.error(error);
    if (!res.headersSent) fail(res, 400, 'La requête n’a pas pu être traitée.');
    else res.end();
  }
}).listen(port, () => console.log(`Application disponible sur http://localhost:${port}`));
