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
    if (old?.roomId === data.roomId && old.revision >= data.revision) return;
    if (old && old.roomId !== data.roomId && !allowRoomChange) return;
    generation.current++;
    offset.current = data.now - Date.now();
    setNow(data.now);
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
      else {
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
      await request('health');
      setPing(Math.round(performance.now() - start));
      setConnected(true);
      setType(type => type === 'ws' ? type : 'http');
    } catch {
      setConnected(false);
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
        const msg = JSON.parse(event.data);
        if (msg.ready) setType('ws');
        else if (msg.roomId) receive(msg);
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
    const timer = setInterval(() => setNow(Date.now() + offset.current), 100);
    return () => clearInterval(timer);
  }, [room?.status]);

  const elapsed = room?.status === 'in_progress' ? Math.max(0, now - room.lastMoveTime) : 0;
  return {
    room, clear, command, error, isSearchingPool, connectionType, pingMs,
    isConnected, isChecking, checkConnection,
    whiteTimeMs: room && Math.max(0, room.whiteTimeMs - (room.turn === 'w' ? elapsed : 0)),
    blackTimeMs: room && Math.max(0, room.blackTimeMs - (room.turn === 'b' ? elapsed : 0)),
  };
}
