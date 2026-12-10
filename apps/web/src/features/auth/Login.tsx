import React, { useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorMessage } from '../../shared/api';
import type { Session } from '../../shared/api';
import Icon from '../../shared/Icon';

export default function Login({ signup, onLogin }: { signup: boolean; onLogin: (session: Session) => void }) {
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
      const credentials = { email: String(form.get('email')).trim(), password: String(form.get('password')) };
      const session = await api<Session>(signup ? '/auth/signup' : '/auth/login', {
        method: 'POST',
        body: signup ? { name: String(form.get('name')).trim(), ...credentials } : credentials,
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
          <h1 id="login-title">{signup ? 'Create an account' : 'Sign in'}</h1>
          <p>{signup ? 'Create an account to start or join a project.' : 'Use your work email to open your workspace.'}</p>
          {error && <div className="dw-alert" role="alert">{error}</div>}
          <fieldset disabled={pending} className="dw-stack">
            {signup && <label className="dw-field">Name<input name="name" autoComplete="name" maxLength={100} required /></label>}
            <label className="dw-field">Email<input name="email" type="email" autoComplete="username" placeholder="you@example.com" maxLength={254} required /></label>
            <label className="dw-field" htmlFor="login-password">Password</label>
            <div className="dw-password">
              <input id="login-password" name="password" type={visible ? 'text' : 'password'} autoComplete={signup ? 'new-password' : 'current-password'} minLength={signup ? 8 : undefined} maxLength={128} aria-describedby={signup ? 'signup-password-hint' : undefined} required />
              <button type="button" className="dw-link-button" aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? 'Hide' : 'Show'}</button>
            </div>
            {signup && <small id="signup-password-hint" className="dw-muted">Use at least 8 characters.</small>}
            <button type="submit" className="dw-button dw-primary">{signup ? (pending ? 'Creating account...' : 'Create account') : (pending ? 'Signing in...' : 'Sign in')}<Icon name="arrow" /></button>
          </fieldset>
          <p className="dw-auth-switch">{signup ? 'Already have an account? ' : 'Need an account? '}<a className="dw-link-button" href={signup ? '/' : '/signup'}>{signup ? 'Sign in' : 'Sign up'}</a></p>
        </form>
      </section>
    </main>
  );
}
