import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, RefreshCw } from 'lucide-react';
import * as api from '../data.js';
import { roles, validUsername } from '../finance.js';
import { Button, Card, IconButton, Modal, Skeleton, Status, ErrorMessage, Empty } from './UI.jsx';
import { Table, Cell } from './Tables.jsx';

const blank = { username: '', display_name: '', role: 'student', branch_id: '', active: true, password: '' };

function UserForm({ account, branches, currentUser, onClose, onSaved }) {
    const [v, V] = useState(() => account ? { ...account, password: '' } : { ...blank, branch_id: branches.find(b => b.active)?.id || '' });
    const [busy, B] = useState(false), [error, E] = useState('');
    const own = account?.id === currentUser.id;
    const set = (key, value) => V(x => ({ ...x, [key]: value }));
    return <Modal title={account ? 'Edit user' : 'Create user'} onClose={onClose} busy={busy}>
        <form onSubmit={async e => {
            e.preventDefault(); E(''); B(true);
            try {
                if (!validUsername(v.username)) throw Error('Username must start with a letter and have 3–32 letters, numbers, dots, underscores or hyphens.');
                if (!account && v.password.length < 8) throw Error('Password must contain at least 8 characters.');
                if (v.password && v.password.length < 8) throw Error('Password must contain at least 8 characters.');
                if (!['admin', 'principal'].includes(v.role) && !v.branch_id) throw Error('Select a branch.');
                await api.saveUser({ ...v, username: v.username.trim().toLowerCase(), display_name: v.display_name.trim(), branch_id: ['admin', 'principal'].includes(v.role) ? null : v.branch_id });
                onSaved();
            } catch (err) { E(err.message); } finally { B(false); }
        }}>
            {error && <div className="error" role="alert">{error}</div>}
            <div className="form-grid">
                <label>Username<input required minLength={3} maxLength={32} autoComplete="off" disabled={!!account} value={v.username} onChange={e => set('username', e.target.value)}/></label>
                <label>Display name<input required maxLength={120} value={v.display_name} onChange={e => set('display_name', e.target.value)}/></label>
                <label>Role<select value={v.role} disabled={own} onChange={e => set('role', e.target.value)}>{Object.entries(roles).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
                {!['admin', 'principal'].includes(v.role) && <label>Branch<select required value={v.branch_id || ''} onChange={e => set('branch_id', e.target.value)}><option value="">Select branch</option>{branches.map(b => <option key={b.id} value={b.id}>{b.name}{b.active ? '' : ' (inactive)'}</option>)}</select></label>}
                <label>{account ? 'New password (optional)' : 'Initial password'}<input type="password" autoComplete="new-password" minLength={8} required={!account} value={v.password} onChange={e => set('password', e.target.value)}/></label>
                {account && <label className="check"><input type="checkbox" checked={v.active} disabled={own} onChange={e => set('active', e.target.checked)}/>Active account</label>}
            </div>
            {account && <p className="muted user-hint">Deactivate an account to preserve its payment and audit history. You can delete accounts with no linked records.</p>}
            <footer><Button onClick={onClose} disabled={busy}>Cancel</Button><button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save user'}</button></footer>
        </form>
    </Modal>;
}

export default function UsersPage({ currentUser, branches }) {
    const [users, U] = useState([]), [loading, L] = useState(true), [error, E] = useState(''), [modal, M] = useState(null), [busy, B] = useState(false), [search, S] = useState(''), [notice, N] = useState('');
    const refresh = async () => { L(true); E(''); try { U(await api.listUsers()); } catch (err) { E(err.message); } finally { L(false); } };
    useEffect(() => { refresh(); }, []);
    const saved = () => { M(null); N('User saved.'); refresh(); };
    const remove = async () => {
        B(true); E('');
        try { await api.deleteUser(modal.account.id); M(null); N('User deleted.'); refresh(); }
        catch (err) { E(err.message); M(null); }
        finally { B(false); }
    };
    const filtered = users.filter(u => `${u.username} ${u.display_name} ${u.role}`.toLowerCase().includes(search.toLowerCase()));
    return <><Card main title="Users" sub={`${users.length} accounts`} actions={<><Button icon={RefreshCw} onClick={refresh} disabled={loading}>Refresh</Button><Button variant="primary" icon={Plus} onClick={() => M({ type: 'form' })}>Add User</Button></>}>
            {notice && <p className="notice" role="status">{notice}</p>}{error && <ErrorMessage message={error} onRetry={refresh}/>}
            <label className="search-field">Find user<input value={search} onChange={e => S(e.target.value)} placeholder="Enter name, username or role"/></label>
            {loading ? <Skeleton/> : filtered.length ? <Table label="Users" heads={['Username', 'Name', 'Role', 'Branch', 'Status', 'Action']}>{filtered.map(u => <tr key={u.id}><Cell label="Username">{u.username}</Cell><Cell label="Name">{u.display_name}</Cell><Cell label="Role">{roles[u.role] || u.role}</Cell><Cell label="Branch">{branches.find(b => b.id === u.branch_id)?.name || 'All branches'}</Cell><Cell label="Status"><Status value={u.active ? 'active' : 'inactive'}/></Cell><Cell label="Action" className="action-cell"><div className="actions"><IconButton icon={Pencil} tone="edit" label={'Edit ' + u.username} onClick={() => M({ type: 'form', account: u })}/>{u.id !== currentUser.id && <IconButton icon={Trash2} tone="delete" label={'Delete ' + u.username} onClick={() => M({ type: 'delete', account: u })}/>}</div></Cell></tr>)}</Table> : <Empty title="No users found" description="Try another search or add an account."/>}
        </Card>
        {modal?.type === 'form' && <UserForm account={modal.account} branches={branches} currentUser={currentUser} onClose={() => M(null)} onSaved={saved}/>}
        {modal?.type === 'delete' && <Modal title="Delete user" onClose={() => M(null)} busy={busy}><p>Delete <strong>{modal.account.username}</strong>? This removes their sign-in account. Accounts with linked payment or audit records must be deactivated instead.</p><footer><Button onClick={() => M(null)} disabled={busy}>Cancel</Button><Button variant="danger" onClick={remove} disabled={busy}>{busy ? 'Deleting…' : 'Delete user'}</Button></footer></Modal>}
    </>;
}
