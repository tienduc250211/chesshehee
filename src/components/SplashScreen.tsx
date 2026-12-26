import { useEffect, useRef, useState } from 'react';
import type { PlayerProfile } from '../types';

interface Props {
  currentProfile: PlayerProfile;
  onLogin: (profile: PlayerProfile) => void;
  onEnterAsGuest: () => void;
}

export function SplashScreen({ currentProfile, onLogin, onEnterAsGuest }: Props) {
  const [name, setName] = useState(currentProfile.username);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog className="nickname" ref={dialog} onCancel={onEnterAsGuest}>
    <form onSubmit={event => {
      event.preventDefault();
      if (name.trim()) onLogin({ ...currentProfile, username: name.trim() });
    }}>
      <img src="/rook.svg" width="50" alt=""/>
      <label htmlFor="nickname">Gọi bạn là gì nhỉ?</label>
      <p>Biệt danh dùng khi chơi với bạn bè. Hồ sơ chỉ lưu trên trình duyệt này.</p>
      <input id="nickname" autoFocus maxLength={30} required value={name} onChange={e => setName(e.target.value)}/>
      <div><button type="button" onClick={onEnterAsGuest}>Để sau</button>
        <button className="play" disabled={!name.trim()}>Lưu tên</button></div>
    </form>
  </dialog>;
}
