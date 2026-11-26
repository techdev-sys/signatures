import { LockKeyhole, Store } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { signInStaff, type StaffUser } from '../../services/staffApi';

export function StaffLogin({ onSignedIn }: { onSignedIn: (user: StaffUser) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      onSignedIn(await signInStaff(email.trim(), password));
    } catch (signInError) {
      setError(signInError instanceof Error ? signInError.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="staff-auth-shell">
      <section className="staff-auth-card">
        <div className="staff-auth-mark"><Store size={28} /></div>
        <span className="eyebrow">SIGNATURES OPERATIONS</span>
        <h1>Staff sign in</h1>
        <p>Use your employee account. Your assigned branch is selected automatically.</p>
        <form onSubmit={submit}>
          <label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required /></label>
          <label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required /></label>
          {error && <div className="staff-auth-error">{error}</div>}
          <button className="primary-button" disabled={submitting}>
            <LockKeyhole size={17} />{submitting ? 'Signing in...' : 'Sign in securely'}
          </button>
        </form>
      </section>
    </main>
  );
}
