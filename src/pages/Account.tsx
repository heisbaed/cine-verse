import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useSEO } from '@/hooks/useSEO';

export default function Account() {
  const auth = useAuth();
  const location = useLocation();
  const [create, setCreate] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useSEO({ title: 'Your Cineverse account', noindex: true });
  const redirect = new URLSearchParams(location.search).get('returnTo');
  const destination = redirect?.startsWith('/') && !redirect.startsWith('//') && !redirect.startsWith('/account') && !redirect.includes(String.fromCharCode(92)) ? redirect : '/';
  if (auth.user && !auth.user.isAnonymous && redirect) return <Navigate to={destination} replace />;
  const run = async (action: () => Promise<void>) => {
    setBusy(true); setMessage('');
    try { await action(); }
    catch { setMessage('Unable to complete this request. Check your connection and try again.'); }
    finally { setBusy(false); }
  };
  return <section className="mx-auto flex min-h-[75vh] w-full max-w-md flex-col justify-center px-5 py-12">
    <h1 className="text-3xl font-bold">{auth.user && !auth.user.isAnonymous ? 'Your account' : create ? 'Create your account' : 'Welcome to Cineverse'}</h1>
    {auth.authLoading ? <p role="status" className="mt-6">Loading your account…</p> : auth.user && !auth.user.isAnonymous ? <div className="mt-6 flex flex-col gap-4">
      <p>{auth.user.email || auth.user.displayName}</p><Link to="/" className="rounded-xl bg-gold p-3 text-center font-semibold text-black">Continue to Cineverse</Link>
      <button onClick={() => void run(auth.logOut)} className="p-3 text-sm">Sign out</button>
    </div> : <>
      <form className="mt-7 flex flex-col gap-4" onSubmit={e => { e.preventDefault(); void run(() => create ? auth.signUpWithEmail(email, password) : auth.signInWithEmail(email, password)); }}>
        <label className="text-sm">Email<input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} className="mt-2 w-full rounded-xl border border-white/20 bg-surface px-4 py-3" /></label>
        <label className="text-sm">Password<input required type="password" minLength={create ? 6 : undefined} autoComplete={create ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} className="mt-2 w-full rounded-xl border border-white/20 bg-surface px-4 py-3" /></label>
        <button disabled={busy} className="rounded-xl bg-gold p-3 font-semibold text-black disabled:opacity-50">{busy ? 'Please wait…' : create ? 'Create account' : 'Sign in'}</button>
      </form>
      <button disabled={busy} onClick={() => void run(auth.signInWithGoogle)} className="mt-3 rounded-xl border border-white/25 p-3 font-semibold">Continue with Google</button>
      <button disabled={busy} onClick={() => { setCreate(!create); setMessage(''); }} className="mt-5 text-sm text-gold">{create ? 'Already have an account? Sign in' : 'New here? Create an account'}</button>
      <button disabled={busy || !email.trim()} onClick={() => void run(async () => { await auth.resetPassword(email); setMessage('If an account uses this email, password reset instructions will be sent.'); })} className="mt-3 text-sm text-white/70">Reset password</button>
    </>}
    {(auth.authError || message) && <p role="status" className="mt-4 text-sm">{auth.authError || message}</p>}
    <Link to="/download" className="mt-7 text-center text-sm text-white/70">Download the Android app</Link>
  </section>;
}
