import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { TimeControlKey } from '../types';
import { TIME_CONTROLS } from '../data/chessData';

export type Account = { id: string; handle: string; name: string };
type Person = { handle: string; name: string };
type Invite = Person & { id: string; kind: 'friend' | 'game'; tc?: TimeControlKey; outgoing: number };

export async function community<T>(route: string, body?: object): Promise<T> {
  const res = await fetch('/api/' + route, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Có lỗi khi kết nối.');
  return data;
}

export function AccountDialog({ account, close, onChange }: {
  account: Account | null; close: () => void; onChange: (next: Account | null) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      if (account) {
        await community('account/logout', {});
        onChange(null);
      } else {
        const result = await community<{account: Account}>('account/' + (register ? 'register' : 'login'),payload);
        onChange(result.account);
      }
      close();
    } catch (err) {
      setError((err as Error).message);
    } finally { setBusy(false); }
  }
  return <dialog ref={dialog} className="nickname community-dialog" onCancel={e => {e.preventDefault(); if (!busy) close();}}>
    <form onSubmit={submit}>
      <h2>{account ? account.name : register ? 'Tạo tài khoản' : 'Đăng nhập'}</h2>
      {account ? <p>@{account.handle} · Gửi tên này cho bạn bè nhé.</p> : <>
        {register && <label>Biệt danh<input name="name" autoComplete="nickname" maxLength={30} required/></label>}
        <label>Tên tài khoản<input name="handle" autoComplete="username" minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" required/></label>
        <label>Mật khẩu<input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={10} maxLength={128} required/></label>
        {register && <p>Giữ mật khẩu cẩn thận. Hiện chưa có cách đặt lại qua email.</p>}
      </>}
      {error && <p role="alert" className="problem">{error}</p>}
      <button className="play" disabled={busy}>{account ? 'Đăng xuất' : register ? 'Tạo tài khoản' : 'Đăng nhập'}</button>
      <div className="community-row">
        {!account && <button type="button" disabled={busy} onClick={() => { setRegister(!register); setError(''); }}>
          {register ? 'Đã có tài khoản?' : 'Tạo tài khoản'}
        </button>}
        <button type="button" disabled={busy} onClick={close}>Đóng</button>
      </div>
    </form>
  </dialog>;
}

interface Dashboard { friends: Person[]; invites: Invite[]; roomId?: string }

export function CommunityFriends({ account, onAccount, openRoom }: {
  account: Account | null; onAccount: () => void; openRoom: (roomId: string) => void;
}) {
  const [dashboard,setDashboard] = useState<Dashboard>();
  const [error,setError] = useState('');
  const [handle,setHandle] = useState('');
  const [tc,setTc] = useState<TimeControlKey>('3+2');
  const [pending,setPending] = useState(false);
  const version = useRef(0);

  async function refresh() {
    const request = ++version.current;
    const next = await community<Dashboard>('friends');
    if (version.current === request) setDashboard(next);
  }
  useEffect(() => {
    if (!account) return;
    const poll = () => refresh().catch(err => setError(err.message));
    poll();
    const timer = setInterval(poll, 3500);
    return () => { clearInterval(timer); version.current++; };
  }, [account?.id]);

  const act = async (route: string, data: object) => {
    setPending(true);
    setError('');
    try {
      const result = await community<{roomId?: string}>(route,data);
      if (result.roomId) openRoom(result.roomId);
      else await refresh();
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    } finally { setPending(false); }
  };

  return <section className="community">
    <h1>Bạn bè</h1>
    {!account ? <>
      <p>Đăng nhập để kết bạn và rủ nhau chơi.</p>
      <button className="community-action" onClick={onAccount}>Đăng nhập</button>
    </> : <>
      <p>Tên của bạn là <strong>@{account.handle}</strong>.</p>
      {error && <p role="alert" className="problem">{error}</p>}
      {dashboard?.roomId && <button className="community-action" onClick={() => openRoom(dashboard.roomId!)}>Vào phòng đang mở</button>}
      <form className="community-row" onSubmit={async e => {
        e.preventDefault();
        if (await act('friends/invite', {handle,kind:'friend'})) setHandle('');
      }}>
        <input aria-label="Tên tài khoản của bạn bè" placeholder="Tên tài khoản" value={handle} onChange={e => setHandle(e.target.value)}
          required maxLength={24}/>
        <button className="community-action" disabled={pending}>Gửi lời mời kết bạn</button>
      </form>
      <h2>Lời mời</h2>
      {dashboard?.invites.length === 0 && <p>Chưa có lời mời.</p>}
      {dashboard?.invites.map(invite => <div className="community-card" key={invite.id}>
        <div>
          <strong>{invite.name}</strong> <small>@{invite.handle}</small>
          <p>{invite.kind === 'friend' ? 'Kết bạn' : 'Mời chơi ' + invite.tc} {invite.outgoing ? '· Đã gửi' : ''}</p>
        </div>
        {!invite.outgoing && <button className="community-action" disabled={pending}
          onClick={() => act('friends/invite/' + invite.id + '/respond',{accept:true})}>Đồng ý</button>}
        <button disabled={pending} onClick={() => act('friends/invite/' + invite.id + '/respond',{accept:false})}>
          {invite.outgoing ? 'Hủy' : 'Từ chối'}
        </button>
      </div>)}
      <h2>Danh sách bạn bè</h2>
      {dashboard?.friends.length === 0 && <p>Nhập tên tài khoản của một người bạn ở trên.</p>}
      {!!dashboard?.friends.length && <label>Thời gian mời chơi <select value={tc} onChange={e => setTc(e.target.value as TimeControlKey)}>
        {TIME_CONTROLS.map(control => <option key={control.key} value={control.key}>{control.key}</option>)}
      </select></label>}
      {dashboard?.friends.map(friend => <div className="community-card" key={friend.handle}>
        <div><strong>{friend.name}</strong> <small>@{friend.handle}</small></div>
        <button className="community-action" disabled={pending}
          onClick={() => act('friends/invite',{handle:friend.handle,kind:'game',tc})}>Mời chơi</button>
      </div>)}
      {!dashboard && !error && <p role="status">Đang tải…</p>}
    </>}
  </section>;
}

export function CommunityRanking() {
  const [mode,setMode] = useState('blitz');
  const [players,setPlayers] = useState<(Person & {rating:number; games:number})[]>();
  const [error,setError] = useState('');
  useEffect(() => {
    let mounted = true;
    setPlayers(undefined);
    setError('');
    community<{players: (Person & {rating:number; games:number})[]}>('rankings/' + mode)
      .then(value => { if (mounted) setPlayers(value.players); })
      .catch(err => { if (mounted) setError(err.message); });
    return () => {mounted = false;};
  }, [mode]);
  return <section className="community">
    <h1>Bảng xếp hạng</h1>
    <p>Mỗi thể thức bắt đầu ở 1.200 Elo. Cả hai cần đăng nhập và ván phải có ít nhất hai lượt đi để tính điểm.</p>
    <div className="community-row">{['bullet','blitz','rapid'].map(item => <button key={item}
      aria-pressed={mode===item} onClick={() => setMode(item)}>{item === 'bullet' ? 'Siêu chớp' : item === 'blitz' ? 'Cờ chớp' : 'Cờ nhanh'}</button>)}</div>
    {error ? <p role="alert">{error}</p> : !players ? <p role="status">Đang tải…</p> : players.length === 0 ?
      <p>Chưa có ván tính điểm ở thể thức này.</p> :
      <ol className="community-ranking">{players.map((player,index) => <li className="community-card" key={player.handle}>
        <span>{index+1}.</span>
        <div><strong>{player.name}</strong> <small>@{player.handle}</small></div>
        <span>{player.rating} Elo · {player.games} ván</span>
      </li>)}</ol>}
  </section>;
}
