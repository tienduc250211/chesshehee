import { useEffect, useRef, useState } from 'react';
import type { RoomView } from '../types';

function tabKey() {
  let key = sessionStorage.getItem('openchess.key');
  if (!key) {
    key = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('');
    sessionStorage.setItem('openchess.key', key);
  }
  return key;
}

type Snapshot = RoomView & { now: number };
type Reply = Snapshot | { queued: boolean };
const unavailable = 'Không tìm thấy API chesshehee ở địa chỉ này. Hãy mở bản có máy chủ để chơi online.';

class MissingApi extends Error {}

export function useOnline() {
  const [key] = useState(tabKey);
  const [room, setRoom] = useState<Snapshot | null>(null);
  const latest = useRef<Snapshot | null>(null);
  const [isSearchingPool, setSearching] = useState(false);
  const [connectionType, setType] = useState<'ws' | 'http' | 'checking'>('checking');
  const [pingMs, setPing] = useState(0);
  const [isConnected, setConnected] = useState(false);
  const [isChecking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [connectionIssue, setConnectionIssue] = useState('');
  const [now, setNow] = useState(Date.now);
  const offset = useRef(0);
  const generation = useRef(0);
  const pending = useRef(false);

  function clear() {
    generation.current++;
    sessionStorage.removeItem('openchess.room');
    latest.current = null;
    setRoom(null);
    setSearching(false);
  }

  function receive(data: Reply, allowRoomChange = false) {
    if ('queued' in data) {
      if (!latest.current) setSearching(data.queued);
      return;
    }
    const old = latest.current;
    if (old?.roomId === data.roomId && old.revision > data.revision) return;
    if (old && old.roomId !== data.roomId && !allowRoomChange) return;
    offset.current = data.now - performance.now();
    setNow(data.now);
    if (old?.roomId === data.roomId && old.revision === data.revision) return;
    generation.current++;
    latest.current = data;
    setRoom(data);
    setSearching(false);
    setError('');
    sessionStorage.setItem('openchess.room', data.roomId);
  }

  async function request(path: string, body?: object) {
    const response = await fetch('/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'X-Guest-Key': key, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.headers.get('Content-Type')?.includes('application/json')) {
      if (response.ok || response.status === 404) throw new MissingApi(unavailable);
      throw new Error('Máy chủ chưa phản hồi đúng định dạng.');
    }
    const data = await response.json();
    if (!response.ok) throw Object.assign(new Error(data.error), { status: response.status });
    return data;
  }

  async function command(path: string, body: object = {}) {
    if (pending.current) {
      setError('Đang gửi thao tác trước. Hãy thử lại sau một chút.');
      return false;
    }
    pending.current = true;
    generation.current++;
    setError('');
    try {
      const reply = await request(path, body);
      if (path.endsWith('/cancel')) clear();
      else receive(reply, path === 'rooms/join');
      return true;
    } catch (err) {
      if ((err as { status?: number }).status) setError((err as Error).message);
      else if (err instanceof MissingApi) {
        setConnected(false);
        setConnectionIssue(err.message);
      } else {
        setConnected(false);
        setError('Chưa nhận được phản hồi. Hãy kiểm tra lại bàn cờ sau khi kết nối.');
      }
      return false;
    } finally {
      pending.current = false;
    }
  }

  async function checkConnection() {
    setChecking(true);
    const start = performance.now();
    try {
      const health = await request('health');
      if (health?.status !== 'ok' || typeof health.timestamp !== 'number') throw new MissingApi(unavailable);
      setConnectionIssue('');
      setPing(Math.round(performance.now() - start));
      setConnected(true);
      setType(type => type === 'ws' ? type : 'http');
    } catch (err) {
      setConnected(false);
      setConnectionIssue(err instanceof MissingApi ? err.message : '');
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    let closed = false;
    let socket: WebSocket;
    let retry: ReturnType<typeof setTimeout>;
    const connect = () => {
      socket = new WebSocket(location.origin.replace(/^http/, 'ws') + '/ws');
      socket.onmessage = event => {
        if (closed) return;
        try {
          const msg = JSON.parse(event.data);
          if (msg?.ready) setType('ws');
          else if (msg?.roomId) receive(msg);
        } catch {
          socket.close();
        }
      };
      socket.onopen = () => socket.send(JSON.stringify({ key }));
      socket.onclose = () => {
        if (closed) return;
        setType('http');
        retry = setTimeout(connect, 4000);
      };
    };
    connect();
    checkConnection();
    const ping = setInterval(checkConnection, 10000);
    return () => {
      closed = true;
      clearTimeout(retry);
      clearInterval(ping);
      socket.close();
    };
  }, [key]);

  useEffect(() => {
    if (room?.status === 'completed') return;
    let closed = false;
    let busy = false;
    async function sync() {
      if (busy || pending.current) return;
      busy = true;
      const version = generation.current;
      const code = sessionStorage.getItem('openchess.room');
      try {
        const data = await request(code ? 'rooms/' + code + '/sync' : 'matchmaking/poll');
        if (!closed && generation.current === version) {
          setConnected(true);
          receive(data);
        }
      } catch (err) {
        if (closed || generation.current !== version) return;
        const status = (err as { status?: number }).status;
        if (!status) setConnected(false);
        if (status === 401) setError((err as Error).message);
        if (err instanceof MissingApi) setConnectionIssue(err.message);
        if (status === 404) {
          clear();
          setError('Phòng đã hết hạn.');
        }
      } finally {
        busy = false;
      }
    }
    sync();
    const live = connectionType === 'ws' && room?.yourColor && !isSearchingPool;
    const timer = setInterval(sync, !room && !isSearchingPool ? 12000 : live ? 6000 : 1200);
    const offline = () => setConnected(false);
    window.addEventListener('online', sync);
    window.addEventListener('offline', offline);
    window.addEventListener('focus', sync);
    return () => {
      closed = true;
      clearInterval(timer);
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', offline);
      window.removeEventListener('focus', sync);
    };
  }, [room?.roomId, room?.status, isSearchingPool, connectionType]);

  useEffect(() => {
    if (room?.status !== 'in_progress') return;
    const timer = setInterval(() => setNow(performance.now() + offset.current), 100);
    return () => clearInterval(timer);
  }, [room?.status]);

  const elapsed = room?.status === 'in_progress' ? Math.max(0, now - room.lastMoveTime) : 0;
  return {
    room, clear, command, error, isSearchingPool, connectionType, pingMs,
    isConnected, isChecking, checkConnection, connectionIssue,
    whiteTimeMs: room && Math.max(0, room.whiteTimeMs - (room.turn === 'w' ? elapsed : 0)),
    blackTimeMs: room && Math.max(0, room.blackTimeMs - (room.turn === 'b' ? elapsed : 0)),
  };
}
