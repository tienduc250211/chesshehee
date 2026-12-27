import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { DatabaseSync } from 'node:sqlite';
import { controls, GameError, type Room } from './game';
import type { TimeControlKey } from '../src/types';

const derive = promisify(scrypt);
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const handlePattern = /^[a-z0-9_]{3,24}$/;
export const category = (tc: TimeControlKey) => tc === '1+0' ? 'bullet' : tc.startsWith('10+') || tc.startsWith('15+') ? 'rapid' : 'blitz';
type Account = { id: string; handle: string; name: string };
type Invite = { id: string; sender: string; recipient: string; kind: string; tc: TimeControlKey; expires: number };

export class Social {
  constructor(private db: DatabaseSync) {
    db.exec('PRAGMA foreign_keys=ON');
    db.exec([
      'CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, handle TEXT UNIQUE NOT NULL, name TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL)',
      'CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id), expires INTEGER NOT NULL)',
      'CREATE TABLE IF NOT EXISTS friends (a TEXT NOT NULL REFERENCES accounts(id), b TEXT NOT NULL REFERENCES accounts(id), PRIMARY KEY (a,b))',
      'CREATE TABLE IF NOT EXISTS invites (id TEXT PRIMARY KEY, sender TEXT NOT NULL REFERENCES accounts(id), recipient TEXT NOT NULL REFERENCES accounts(id), kind TEXT NOT NULL, tc TEXT, expires INTEGER NOT NULL)',
      'CREATE TABLE IF NOT EXISTS ratings (account TEXT NOT NULL REFERENCES accounts(id), category TEXT NOT NULL, rating INTEGER NOT NULL, games INTEGER NOT NULL, PRIMARY KEY(account, category))',
      'CREATE TABLE IF NOT EXISTS rated_games (game TEXT PRIMARY KEY)',
    ].join(';'));
  }

  account(id: string) {
    return this.db.prepare('SELECT id,handle,name FROM accounts WHERE id=?').get(id) as Account | undefined;
  }

  session(token?: string) {
    if (!token || !/^[0-9a-f]{64}$/.test(token)) return;
    return this.db.prepare('SELECT account FROM sessions WHERE token=? AND expires>?')
      .get(digest(token), Date.now())?.account as string | undefined;
  }

  logout(token?: string) {
    if (token) this.db.prepare('DELETE FROM sessions WHERE token=?').run(digest(token));
  }

  async authenticate(data: Record<string, unknown>, register: boolean, previous?: string) {
    const handle = typeof data.handle === 'string' ? data.handle.trim().toLowerCase() : '';
    const password = typeof data.password === 'string' ? data.password : '';
    if (!handlePattern.test(handle) || password.length < 10 || password.length > 128) {
      throw new GameError('Tên tài khoản cần 3–24 chữ cái không dấu, số hoặc dấu _. Mật khẩu cần 10–128 ký tự.');
    }
    const name = (typeof data.name === 'string' ? data.name.trim() : '') || handle;
    if (register && (!name || name.length > 30 || /[\u0000-\u001f\u007f]/.test(name))) {
      throw new GameError('Biệt danh cần 1–30 ký tự.');
    }
    const existing = this.db.prepare('SELECT * FROM accounts WHERE handle=?').get(handle);
    if (register && existing) throw new GameError('Tên tài khoản đã được dùng.', 409);
    const salt = String(!register && existing ? existing.salt : randomBytes(16).toString('hex'));
    const hash = await derive(password, salt, 64) as Buffer;
    if (!register && (!existing || !timingSafeEqual(hash, Buffer.from(String(existing.hash), 'hex')))) {
      throw new GameError('Tên tài khoản hoặc mật khẩu chưa đúng.', 401);
    }
    const id = register ? 'account:' + randomBytes(16).toString('hex') : String(existing!.id);
    const token = randomBytes(32).toString('hex');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      if (register) {
        const inserted = this.db.prepare('INSERT INTO accounts VALUES(?,?,?,?,?) ON CONFLICT(handle) DO NOTHING')
          .run(id, handle, name, salt, hash.toString('hex'));
        if (!inserted.changes) throw new GameError('Tên tài khoản đã được dùng.', 409);
      }
      const now = Date.now();
      this.db.prepare('DELETE FROM sessions WHERE expires<=?').run(now);
      this.db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(token), id, now + 30 * 86400000);
      this.logout(previous);
      const account = this.account(id);
      this.db.exec('COMMIT');
      return { token, account };
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  player(id: string, tc: TimeControlKey) {
    const account = this.account(id);
    if (account) return { username: account.name, rating: this.rating(id, category(tc)) };
  }

  private rating(id: string, mode: string) {
    return Number(this.db.prepare('SELECT rating FROM ratings WHERE account=? AND category=?')
      .get(id, mode)?.rating ?? 1200);
  }

  rate(room: Room) {
    const { w, b } = room.seats;
    const result = room.gameOverResult;
    if (!b || !result || room.moves.length < 2 || !this.account(w) || !this.account(b)) return;
    if (!this.db.prepare('INSERT OR IGNORE INTO rated_games VALUES(?)').run(room.gameId!).changes) return;
    const mode = category(room.timeControl);
    const white = this.rating(w, mode);
    const black = this.rating(b, mode);
    const score = result.winner === 'draw' ? 0.5 : result.winner === 'w' ? 1 : 0;
    const delta = Math.round(32 * (score - 1 / (1 + 10 ** ((black - white) / 400))));
    result.eloChanges = { white: delta, black: -delta };
    const update = this.db.prepare(
      'INSERT INTO ratings VALUES(?,?,?,1) ON CONFLICT(account,category) DO UPDATE SET rating=excluded.rating,games=games+1');
    update.run(w,mode,white + delta);
    update.run(b,mode,black - delta);
  }

  ranking(mode: string) {
    if (!['bullet','blitz','rapid'].includes(mode)) throw new GameError('Hạng đấu không hợp lệ.');
    return this.db.prepare('SELECT handle,name,rating,games FROM ratings JOIN accounts ON account=id WHERE category=? ORDER BY rating DESC, games DESC, handle ASC LIMIT 100').all(mode);
  }

  dashboard(id: string) {
    const friends = this.db.prepare('SELECT handle,name FROM friends JOIN accounts ON id=CASE WHEN a=? THEN b ELSE a END WHERE a=? OR b=? ORDER BY handle').all(id,id,id);
    const invites = this.db.prepare('SELECT i.id,kind,tc, a.handle,a.name,sender=? AS outgoing FROM invites i JOIN accounts a ON a.id=CASE WHEN sender=? THEN recipient ELSE sender END WHERE (sender=? OR recipient=?) AND expires>? ORDER BY expires').all(id,id,id,id,Date.now());
    return { friends, invites };
  }

  invite(id: string, data: Record<string, unknown>) {
    const target = typeof data.handle === 'string' ? data.handle.trim().replace(/^@/, '').toLowerCase() : '';
    const other = this.db.prepare('SELECT id FROM accounts WHERE handle=?').get(target)?.id as string | undefined;
    if (!other || id === other) throw new GameError('Không tìm thấy tài khoản bạn muốn mời.', 404);
    const [a,b] = [id,other].sort();
    const friends = !!this.db.prepare('SELECT 1 FROM friends WHERE a=? AND b=?').get(a,b);
    const kind = data.kind === 'game' ? 'game' : 'friend';
    const tc = data.tc as TimeControlKey;
    if (kind === 'game' && (!friends || !controls.has(tc))) throw new GameError('Chỉ mời chơi với bạn bè và thể thức hợp lệ.');
    if (kind === 'friend' && friends) throw new GameError('Hai bạn đã kết bạn.');
    this.db.prepare('DELETE FROM invites WHERE expires<=?').run(Date.now());
    if (this.db.prepare('SELECT 1 FROM invites WHERE kind=? AND ((sender=? AND recipient=?) OR (sender=? AND recipient=?))').get(kind,a,b,b,a)) {
      throw new GameError('Đã có lời mời đang chờ.');
    }
    this.db.prepare('INSERT INTO invites VALUES(?,?,?,?,?,?)').run(
      randomBytes(16).toString('hex'), id, other, kind, kind === 'game' ? tc : null,
      Date.now() + (kind === 'game' ? 300000 : 7 * 86400000));
  }

  respond(id: string, inviteId: string, accept: boolean, start: (invite: Invite) => string) {
    const invite = this.db.prepare('SELECT * FROM invites WHERE id=? AND expires>?')
      .get(inviteId,Date.now()) as Invite | undefined;
    if (!invite || (invite.recipient !== id && (accept || invite.sender !== id))) {
      throw new GameError('Lời mời đã hết hạn hoặc không còn hiệu lực.', 404);
    }
    if (accept && invite.kind === 'game') return start(invite);
    this.db.exec('BEGIN IMMEDIATE');
    try {
      if (accept) {
        const [a,b] = [invite.sender, invite.recipient].sort();
        this.db.prepare('INSERT OR IGNORE INTO friends VALUES(?,?)').run(a,b);
      }
      this.forgetInvite(inviteId);
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  forgetInvite(id: string) {
    this.db.prepare('DELETE FROM invites WHERE id=?').run(id);
  }
}
