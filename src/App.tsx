import {useCallback, useEffect, useState} from 'react';
import {Login} from './Login';
import {Editor} from './Editor';

type AuthState = 'checking' | 'signed-out' | 'signed-in' | 'not-set-up';

export const App: React.FC = () => {
  const [auth, setAuth] = useState<AuthState>('checking');
  const [setupError, setSetupError] = useState<string | null>(null);

  const check = useCallback(async () => {
    try {
      const res = await fetch('/api/session', {credentials: 'same-origin'});
      if (res.status === 500) {
        const body = (await res.json().catch(() => ({}))) as {error?: string};
        setSetupError(body.error ?? 'Máy chủ chưa sẵn sàng.');
        setAuth('not-set-up');
        return;
      }
      setAuth(res.ok ? 'signed-in' : 'signed-out');
    } catch {
      setSetupError('Không gọi được máy chủ.');
      setAuth('not-set-up');
    }
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

  const signOut = async () => {
    await fetch('/api/logout', {method: 'POST', credentials: 'same-origin'});
    setAuth('signed-out');
  };

  return (
    <div className="page">
      <header className="top">
        <h1>
          <span className="spark">✦</span> Personal Editor <span className="spark">✦</span>
        </h1>
        {auth === 'signed-in' ? (
          <button className="ghost" onClick={signOut}>
            Đăng xuất
          </button>
        ) : null}
      </header>
      {auth === 'checking' ? <p className="muted center">Đang mở…</p> : null}
      {auth === 'not-set-up' ? (
        <div className="card narrow">
          <h2>Web chưa được cài xong</h2>
          <p>{setupError}</p>
        </div>
      ) : null}
      {auth === 'signed-out' ? <Login onSignedIn={() => setAuth('signed-in')} /> : null}
      {auth === 'signed-in' ? <Editor onSignedOut={() => setAuth('signed-out')} /> : null}
    </div>
  );
};
