import React, { useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorMessage } from '../../shared/api';
import type { Session } from '../../shared/api';
import Icon from '../../shared/Icon';

export default function Login({ onLogin }: { onLogin: (session: Session) => void }) {
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    setError('');
    setPending(true);
    try {
      const session = await api<Session>('/auth/login', {
        method: 'POST',
        body: { email: String(form.get('email')).trim(), password: String(form.get('password')) },
      });
      onLogin(session);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="dw-login">
      <section className="dw-login-story" aria-label="About Dreams">
        <div className="dw-brand"><span className="dw-brand-mark"><Icon name="logo" /></span> Dreams</div>
        <div className="dw-login-pitch">
          <span className="dw-eyebrow">TEAM WORKSPACE</span>
          <p>Make work<br />move forward<span>.</span></p>
          <div className="dw-login-note">A shared board for every handoff, review, and small win.</div>
        </div>
        <div className="dw-login-foot">DREAMS &nbsp; / &nbsp; WORK TRACKER</div>
      </section>
      <section className="dw-login-pane" aria-labelledby="login-title">
        <form className="dw-login-form dw-controls" onSubmit={submit}>
          <div className="dw-brand dw-brand-mobile"><span className="dw-brand-mark"><Icon name="logo" /></span> Dreams</div>
          <span className="dw-eyebrow">YOUR WORKSPACE</span>
          <h1 id="login-title">Sign in</h1>
          <p>Use your work email to open your workspace.</p>
          {error && <div className="dw-alert" role="alert">{error}</div>}
          <fieldset disabled={pending} className="dw-stack">
            <label className="dw-field">Email<input name="email" type="email" autoComplete="username" placeholder="you@example.com" required /></label>
            <label className="dw-field" htmlFor="login-password">Password</label>
            <div className="dw-password">
              <input id="login-password" name="password" type={visible ? 'text' : 'password'} autoComplete="current-password" required />
              <button type="button" className="dw-link-button" aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? 'Hide' : 'Show'}</button>
            </div>
            <button type="submit" className="dw-button dw-primary">{pending ? 'Signing in...' : 'Sign in'}<Icon name="arrow" /></button>
          </fieldset>
        </form>
      </section>
    </main>
  );
}
