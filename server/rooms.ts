import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { Chess } from 'chess.js';
import type { OnlinePlayer, RoomView, TimeControlKey } from '../src/types';
import { act, controls, GameError, Room, seat, settle, view } from './game';

import { Social } from './social';

type Guest = { id: string; player: OnlinePlayer; tc: TimeControlKey; since: number };
type RequestData = Record<string, unknown>;

function guest(id: string, data: RequestData, now: number): Guest {
  const user = data.user as Partial<OnlinePlayer> | undefined;
  const username = typeof user?.username === 'string' ? user.username.trim().slice(0, 40) : '';
  const tc = (data.timeControl ?? '3+0') as TimeControlKey;
  if (!controls.has(tc)) throw new GameError('Thời gian thi đấu không hợp lệ.');
  const category = tc === '1+0' ? 'bullet' : tc === '10+0' || tc === '15+10' ? 'rapid' : 'blitz';
  const value = (data.ratings as Record<string, unknown>)?.[category] ?? user?.rating;
  const rating = typeof value === 'number' && Number.isInteger(value) ? Math.max(0, Math.min(4000, value)) : 1500;
  return { id, player: { username: username || 'Kỳ thủ', rating }, tc, since: now };
}

export class Rooms {
  readonly social: Social;
  private db: DatabaseSync;
  private games = new Map<string, { room: Room; chess: Chess }>();
  private queue = new Map<string, Guest>();
  private active = new Map<string, string>();

  constructor(file: string, private send: (id: string, state: RoomView) => void) {
    this.db = new DatabaseSync(file);
    // SQLite can silently open an existing file in read-only mode.
    // Probe a real write before accepting requests and roll back the probe.
    try {
      this.db.exec('CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, state TEXT NOT NULL)');
      this.db.exec("BEGIN IMMEDIATE; INSERT INTO rooms VALUES ('__write_probe__','{}'); ROLLBACK;");
    } catch (cause) {
      this.db.close();
      throw new Error('Không ghi được dữ liệu phòng. Kiểm tra CHESS_DB và quyền ghi thư mục.', { cause });
    }
    this.social = new Social(this.db);
    for (const row of this.db.prepare('SELECT state FROM rooms').all()) {
      const room: Room = JSON.parse(String(row.state));
      const chess = new Chess();
      if (room.status === 'in_progress') {
        for (const san of room.moves) chess.move(san);
      }
      this.games.set(room.roomId, { room, chess });
      if (room.status !== 'completed') {
        for (const id of Object.values(room.seats)) this.active.set(id, room.roomId);
      }
    }
    this.tick(Date.now());
  }

  get stats() {
    return { activeRooms: this.games.size, queuedPlayers: this.queue.size };
  }

  private save(room: Room, now: number, invite?: string) {
    room.updatedAt = now;
    room.revision++;
    this.db.exec('BEGIN IMMEDIATE');
    try {
      if (room.gameOverResult && room.gameId) this.social.rate(room);
      if (invite) this.social.forgetInvite(invite);
      this.db.prepare('INSERT OR REPLACE INTO rooms VALUES (?, ?)').run(room.roomId, JSON.stringify(room));
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  private publish(room: Room, chess: Chess) {
    this.games.set(room.roomId, { room, chess });
    for (const id of Object.values(room.seats)) {
      if (room.status === 'completed') this.active.delete(id);
      else this.active.set(id, room.roomId);
      this.send(id, view(room, id));
    }
  }

  private remove(room: Room) {
    this.db.prepare('DELETE FROM rooms WHERE id = ?').run(room.roomId);
    this.games.delete(room.roomId);
    for (const id of Object.values(room.seats)) {
      if (this.active.get(id) === room.roomId) this.active.delete(id);
    }
  }

  tick(now: number) {
    for (const [id, entry] of this.queue) {
      if (now - entry.since >= 120_000) this.queue.delete(id);
    }
    for (const { room, chess } of this.games.values()) {
      if (room.status === 'in_progress') {
        const left = room.turn === 'w' ? room.whiteTimeMs : room.blackTimeMs;
        if (now - room.lastMoveTime >= left) {
          const next = structuredClone(room);
          settle(next, chess, now);
          this.save(next, now);
          this.publish(next, chess);
        }
      } else if (now - room.updatedAt >= (room.status === 'waiting' ? 900_000 : 3600_000)) {
        this.remove(room);
      }
    }
  }

  private create(w: Guest, b: Guest | undefined, now: number, invite?: string) {
    let roomId: string;
    do { roomId = randomBytes(3).toString('hex').toUpperCase(); } while (this.games.has(roomId));
    const ms = Number(w.tc.split('+')[0]) * 60000;
    const room: Room = {
      roomId, gameId: randomBytes(16).toString('hex'), revision: 0, timeControl: w.tc, seats: { w: w.id },
      whitePlayer: w.player, blackPlayer: b?.player, turn: 'w',
      whiteTimeMs: ms, blackTimeMs: ms, lastMoveTime: now, updatedAt: now,
      status: b ? 'in_progress' : 'waiting', moves: [], chatMessages: [],
    };
    if (b) room.seats.b = b.id;
    this.save(room, now, invite);
    this.publish(room, new Chess());
    return room;
  }

  private player(id: string, data: RequestData, now: number) {
    const entry = guest(id,data,now);
    entry.player = this.social.player(id, entry.tc) ?? entry.player;
    return entry;
  }

  acceptGame(invite: { id: string; sender: string; recipient: string; tc: TimeControlKey }) {
    if (this.active.has(invite.sender) || this.active.has(invite.recipient)) {
      throw new GameError('Một trong hai bạn đang có phòng. Hãy đóng phòng đó trước.', 409);
    }
    const now = Date.now();
    const a = this.player(invite.sender, {timeControl: invite.tc}, now);
    const b = this.player(invite.recipient, {timeControl: invite.tc}, now);
    const room = this.create(a,b,now,invite.id);
    this.queue.delete(a.id);
    this.queue.delete(b.id);
    return room.roomId;
  }

  execute(id: string, action: string, data: RequestData, now = Date.now()) {
    const current = this.active.get(id);
    if (action === 'poll') {
      const room = current && this.games.get(current)?.room;
      return room ? view(room, id) : { queued: this.queue.has(id) };
    }
    if (action === 'leave_pool') {
      this.queue.delete(id);
      return { queued: false };
    }
    if (action === 'create_room' || action === 'join_pool') {
      if (current) return view(this.games.get(current)!.room, id);
      const me = this.player(id, data, now);
      if (action === 'create_room') {
        const room = this.create(me, undefined, now);
        this.queue.delete(id);
        return view(room, id);
      }
      for (const other of this.queue.values()) {
        if (other.id === id || other.tc !== me.tc || now - other.since >= 120_000) continue;
        const game = Math.random() < 0.5 ? this.create(me, other, now) : this.create(other, me, now);
        this.queue.delete(other.id);
        this.queue.delete(id);
        return view(game, id);
      }
      this.queue.set(id, me);
      return { queued: true };
    }
    const code = String(data.roomId).trim().toUpperCase();
    const entry = this.games.get(code);
    if (!entry) throw new GameError('Phòng không tồn tại hoặc đã hết hạn.', 404);
    const { room, chess } = entry;
    if (action === 'cancel_room') {
      if (room.status !== 'waiting' || room.seats.w !== id) throw new GameError('Không thể hủy phòng.', 403);
      this.remove(room);
      return { queued: false };
    }
    if (action === 'join_room') {
      if (current && current !== code) throw new GameError('Hãy kết thúc phòng hiện tại trước.', 409);
      if (room.status === 'waiting' && !seat(room, id)) {
        const next = structuredClone(room);
        next.blackPlayer = this.player(id, { ...data, timeControl: room.timeControl }, now).player;
        next.seats.b = id;
        next.status = 'in_progress';
        next.lastMoveTime = now;
        this.save(next, now);
        this.publish(next, chess);
        this.queue.delete(id);
        return view(next, id);
      }
      this.queue.delete(id);
      return view(room, id);
    }
    if (action === 'sync') return view(room, id);

    const next = structuredClone(room);
    try {
      act(next, chess, id, action, data, now);
      this.save(next, now);
    } catch (error) {
      if (next.moves.length > room.moves.length) chess.undo();
      throw error;
    }
    this.publish(next, chess);
    return view(next, id);
  }
}
