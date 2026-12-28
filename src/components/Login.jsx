import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import * as api from '../data.js';
import { Brand, ErrorMessage } from './UI.jsx';

export default function Login({ onLogin }) {
    const [username, setUsername] = useState(''), [password, setPassword] = useState(''), [show, setShow] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
    const submit = async e => {
        e.preventDefault(); setBusy(true); setError('');
        try { onLogin(await api.login(username, password)); }
        catch (err) { setError(err.message); setBusy(false); }
    };
    return <main className="login"><form className="login-form" onSubmit={submit}>
        <Brand/>
        <div className="login-copy"><h1>Welcome Back</h1><p className="muted">Please sign in to continue</p></div>
        <div className="card">
            {api.demo && <div className="notice demo">Demo data only. Do not enter real payment details.</div>}
            {error && <ErrorMessage message={error}/>}
            <label>Username<input required autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={e => setUsername(e.target.value)} placeholder="Enter Username"/></label>
            <label>Password<div className="password"><input required type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter Password"/><button type="button" className="icon-btn" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>{show ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div></label>
            <button className="primary full" disabled={busy}>{busy ? 'Signing in…' : 'Sign In'}</button>
        </div>
    </form></main>;
}
