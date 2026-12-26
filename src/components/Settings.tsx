import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BOARD_THEMES, getSavedBoardTheme, saveBoardTheme } from '../utils/boardThemes';

export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} className="nickname settings" aria-labelledby="settings-title" onCancel={e => {
    e.preventDefault();
    close();
  }}>
    <div className="setting-head">
      <h2 id="settings-title">{title}</h2>
      <button type="button" onClick={close}>Đóng</button>
    </div>
    {children}
  </dialog>;
}

export function Settings({ name, dark, setDark, saveName, close }: {
  name: string; dark: boolean; setDark: (value: boolean) => void; saveName: (value: string) => void; close: () => void;
}) {
  const [theme, setTheme] = useState(getSavedBoardTheme);
  return <Modal title="Cài đặt" close={close}>
    <form onSubmit={e => {
      e.preventDefault();
      const value = String(new FormData(e.currentTarget).get('name') ?? '').trim();
      if (value) saveName(value);
      close();
    }}>
      <label>Tên khi chơi khách<input name="name" defaultValue={name} maxLength={30} required /></label>
      <fieldset>
        <legend>Màu bàn cờ</legend>
        <div className="board-swatches">{Object.values(BOARD_THEMES).map(option => <button key={option.id}
          type="button" aria-pressed={option.id === theme} onClick={() => {
            setTheme(option.id);
            saveBoardTheme(option.id);
            window.dispatchEvent(new Event('storage'));
          }}>
          <span className="squares" aria-hidden="true">
            {[0,1,2,3].map(i => <i key={i} style={{background: i === 0 || i === 3 ? option.lightSquare : option.darkSquare}} />)}
          </span>
          {option.name}
        </button>)}</div>
      </fieldset>
      <label className="theme-toggle"><input type="checkbox" checked={dark} onChange={e => setDark(e.target.checked)} /> Giao diện tối</label>
      <button className="play">Lưu và đóng</button>
    </form>
  </Modal>;
}
