import {useState} from 'react';

export const Login: React.FC<{onSignedIn: () => void}> = ({onSignedIn}) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({password}),
      });
      if (res.ok) {
        onSignedIn();
        return;
      }
      const body = (await res.json().catch(() => ({}))) as {error?: string};
      setError(body.error ?? 'Không đăng nhập được.');
    } catch {
      setError('Không gọi được máy chủ.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card narrow" onSubmit={submit}>
      <h2>Nhập mật khẩu 🐱</h2>
      <label className="field">
        <span>Mật khẩu</span>
        <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
      </label>
      {error ? <p className="error">{error}</p> : null}
      <button className="primary" type="submit" disabled={busy || password.length === 0}>
        {busy ? 'Đang mở…' : 'Vào'}
      </button>
    </form>
  );
};
