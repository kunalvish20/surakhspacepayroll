import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Download, CheckCircle2 } from 'lucide-react';
import * as api from '../data.js';
import { currency, dateTime, toPaise, fee, canAdd, canManageFinance } from '../finance.js';
import { lastMonthRange, startIST, endIST } from '../dates.js';
import { csv } from '../export.js';
import { Brand, Button, Card, Metric, Modal, Pagination, Skeleton, ErrorMessage, Status } from './UI.jsx';
import { EntryForm, BranchForm } from './Forms.jsx';
import { PaymentTable, BranchTable, AuditTable } from './Tables.jsx';
import Sidebar, { pageLabel } from './Sidebar.jsx';
import DateRange from './DateRange.jsx';
const Appearance = lazy(() => import('./Appearance.jsx'));
const UsersPage = lazy(() => import('./UsersPage.jsx'));

const emptySummary = { in: 0, out: 0, net: 0, fee: 0, balance: 0, inCount: 0, outCount: 0 };
const emptyResult = { rows: [], count: 0, summary: emptySummary };
const newFilters = () => ({ amount: '', reference: '', ...lastMonthRange() });

function DeleteConfirm({ item, onClose, onDeleted }) {
    const [busy, setBusy] = useState(false), [error, setError] = useState('');
    const isBranch = item.type === 'deleteBranch';
    const remove = async () => {
        setBusy(true); setError('');
        try { await (isBranch ? api.deleteBranch(item.branch.id) : api.deleteEntry(item.entry.id)); onDeleted(); }
        catch (e) { setError(e.message); setBusy(false); }
    };
    return <Modal title={isBranch ? 'Delete branch' : 'Delete payment'} onClose={onClose} busy={busy}>
        <p>Delete <strong>{isBranch ? item.branch.name : item.entry.reference}</strong>? This cannot be undone. The audit log keeps a copy.</p>
        {isBranch && <p className="muted">A branch with payments or assigned users cannot be deleted. Make it inactive instead.</p>}
        {error && <ErrorMessage message={error}/>}
        <footer><Button onClick={onClose} disabled={busy}>Cancel</Button><Button variant="danger" disabled={busy} onClick={remove}>{busy ? 'Deleting…' : 'Delete'}</Button></footer>
    </Modal>;
}

function Overview({ summary, role, loading, failed }) {
    const money = n => failed ? '—' : currency(n), most = Math.max(summary.in, summary.out, 1);
    if (role === 'student') return <Card main title="Home"><div className="metrics"><Metric name="My payments" value={money(summary.in)} sub={`${summary.inCount} transactions`} loading={loading}/></div></Card>;
    return <Card main title="Home">
        <div className="metrics">
            <Metric name="Total pay-in" value={money(summary.in)} sub={`${summary.inCount} transactions`} loading={loading}/>
            <Metric name="Total payout" value={money(summary.out)} sub={`${summary.outCount} settlements`} loading={loading}/>
            <Metric name="Commission" value={money(summary.fee)} sub="Deducted from payouts" loading={loading}/>
            <Metric name="Balance" value={money(summary.balance)} sub="Pay-in minus payout" tone="positive" loading={loading}/>
        </div>
        {!loading && !failed && <div className="ledger">{[['Pay-in', summary.in, 'payin'], ['Payout', summary.out, 'payout']].map(([label, n, tone]) => <div className="ledger-line" key={label}><div><span>{label}</span><strong>{currency(n)}</strong></div><div className="bar"><i className={tone} style={{ width: `${n / most * 100}%` }}/></div></div>)}</div>}
    </Card>;
}

function PaymentDetails({ row, role, onClose }) {
    const charge = fee(row.amount_paise, row.commission_bps);
    const details = [['Amount', currency(row.amount_paise)], ['Status', <Status value={row.status}/>], ['Transaction id', row.reference], ['Type', row.kind === 'payin' ? 'Pay-in' : 'Payout'], ['Date', dateTime(row.entry_at)],
        ...(role !== 'student' && row.kind === 'payin' ? [['Payer', row.payer_name || '—'], ['UPI', row.vpa || '—']] : []),
        ...(role !== 'student' && row.kind === 'payout' ? [['Commission', `${currency(charge)} (${row.commission_bps / 100}%)`], ['Net paid', currency(row.amount_paise - charge)]] : []),
        ['Remark', row.remark || '—']];
    return <Modal title="Payment details" onClose={onClose}><dl className="detail-list">{details.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl><footer><Button onClick={onClose}>Close</Button></footer></Modal>;
}

export default function Dashboard({ user, onLogout }) {
    const role = user.role, manager = canManageFinance(role);
    const [page, setPage] = useState('home'), [branch, setBranch] = useState('');
    const [meta, setMeta] = useState({ branches: [], students: [] }), [metaBusy, setMetaBusy] = useState(true), [metaError, setMetaError] = useState('');
    const [audit, setAudit] = useState([]);
    const [result, setResult] = useState(emptyResult), [balance, setBalance] = useState(0), [busy, setBusy] = useState(true), [error, setError] = useState('');
    const [draft, setDraft] = useState(newFilters), [filters, setFilters] = useState(null), [limit, setLimit] = useState(10), [offset, setOffset] = useState(0);
    const [revision, setRevision] = useState(0), [modal, setModal] = useState(null), [toast, setToast] = useState('');
    const [collapsed, setCollapsed] = useState(() => localStorage.getItem('surakshape-panel') === 'closed'), [drawer, setDrawer] = useState(false);
    const drawerRef = useRef(null);

    const kind = page.startsWith('payout') ? 'payout' : page.startsWith('payin') ? 'payin' : null, history = page.endsWith('History');
    const branchList = !!kind && !history && !branch, records = page === 'home' || !!branch || (history && !!filters);
    const refresh = () => setRevision(x => x + 1), closeModal = () => setModal(null);

    const go = (next, nextBranch = '', keepDrawer = false) => {
        setPage(next); setBranch(nextBranch); setOffset(0); setDraft(newFilters()); setFilters(null);
        setResult(emptyResult); setError(''); setBusy(true);
        if (!keepDrawer) setDrawer(false);
        window.scrollTo(0, 0);
    };

    useEffect(() => { let timer; const stop = api.watch(() => { clearTimeout(timer); timer = setTimeout(refresh, 400); }); return () => { clearTimeout(timer); stop(); }; }, []);
    useEffect(() => {
        let live = true;
        api.load(role).then(d => { if (live) { setMeta(d); setMetaError(''); } }).catch(e => { if (live) setMetaError(e.message); }).finally(() => { if (live) setMetaBusy(false); });
        return () => { live = false; };
    }, [revision, role]);
    useEffect(() => {
        if (!records && page !== 'audit') return;
        let live = true;
        setBusy(true); setError('');
        const run = async () => {
            if (page === 'audit') { const rows = await api.loadAudit(); if (live) setAudit(rows); return; }
            const query = { branch, kind, limit, offset };
            if (history) Object.assign(query, { amount: filters.amount ? toPaise(filters.amount) : null, reference: filters.reference.trim(), from: startIST(filters.from), to: endIST(filters.to) });
            const [found, whole] = await Promise.all([api.queryEntries(query), branch ? api.queryEntries({ branch, limit: 1 }) : null]);
            if (!live) return;
            if (offset && offset >= found.count) return setOffset(Math.max(0, Math.floor((found.count - 1) / limit) * limit));
            setResult(found);
            if (whole) setBalance(whole.summary.balance);
        };
        run().catch(e => { if (live) { setError(e.message); setResult(emptyResult); } }).finally(() => { if (live) setBusy(false); });
        return () => { live = false; };
    }, [page, branch, filters, limit, offset, revision]);
    useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 3500); return () => clearTimeout(t); }, [toast]);
    useEffect(() => {
        if (!drawer) return;
        const dialog = drawerRef.current, overflow = document.body.style.overflow, wide = matchMedia('(min-width:1024px)'), close = () => setDrawer(false);
        dialog.showModal();
        document.body.style.overflow = 'hidden';
        wide.addEventListener('change', close);
        return () => { dialog.close(); document.body.style.overflow = overflow; wide.removeEventListener('change', close); };
    }, [drawer]);

    const togglePanel = () => {
        if (!matchMedia('(min-width:1024px)').matches) return setDrawer(true);
        localStorage.setItem('surakshape-panel', collapsed ? 'open' : 'closed');
        setCollapsed(!collapsed);
    };
    const search = e => {
        e.preventDefault();
        try { if (draft.amount) toPaise(draft.amount); setFilters({ ...draft }); setOffset(0); setError(''); }
        catch (err) { setError(err.message); }
    };
    const saved = () => { closeModal(); setToast('Saved successfully'); refresh(); };
    const add = id => setModal({ type: 'entry', kind, branch: id });

    const noun = kind === 'payout' ? 'Settlement' : 'Transaction', branchName = meta.branches.find(b => b.id === branch)?.name || 'Branch';
    const listTitle = `${noun} Branch List`, title = branchList ? listTitle : branch ? branchName : pageLabel(page);
    const sidebar = <Sidebar user={user} page={page} go={go} onLogout={onLogout}/>;
    const table = <>{busy ? <Skeleton/> : <PaymentTable rows={result.rows} kind={kind} role={role} branches={meta.branches} onView={row => setModal({ type: 'view', row })} onEdit={entry => setModal({ type: 'entry', entry, kind: entry.kind })} onDelete={entry => setModal({ type: 'deleteEntry', entry })}/>}{result.count > 0 && <Pagination count={result.count} offset={offset} limit={limit} busy={busy} onLimit={n => { setLimit(n); setOffset(0); }} onOffset={setOffset}/>}</>;
    const exportButton = <Button icon={Download} disabled={!result.rows.length || busy} onClick={() => csv(result.rows)}>Export page</Button>;

    return <div className={'app' + (collapsed ? ' collapsed' : '')}>
        <a className="skip-link" href="#main-content">Skip to content</a>
        {sidebar}
        <dialog ref={drawerRef} className="mobile-drawer" aria-label="Navigation" onCancel={e => { e.preventDefault(); setDrawer(false); }} onClick={e => { if (e.target === e.currentTarget) setDrawer(false); }}>{drawer && sidebar}</dialog>
        <main className="workspace" id="main-content">
            <header className="topbar"><button type="button" className="panel-toggle" aria-label="Toggle navigation" onClick={togglePanel}><ChevronLeft size={24} strokeWidth={2.25}/></button><div className="topbar-brand"><Brand/></div></header>
            <div className="content">
                <nav className="breadcrumb" aria-label="Breadcrumb"><button type="button" onClick={() => go('home')}>Dashboard</button><ChevronRight size={16}/>{branch && <><button type="button" onClick={() => go(page)}>{listTitle}</button><ChevronRight size={16}/></>}<span aria-current="page">{title}</span></nav>
                {api.demo && <div className="notice demo">Demo data only. Do not enter real payment details.</div>}
                {(error || metaError) && <ErrorMessage message={error || metaError} onRetry={refresh}/>}

                {page === 'home' && <><Overview summary={result.summary} role={role} loading={busy} failed={!!error}/><Card title="Recent Transactions" actions={exportButton}>{table}</Card></>}
                {branchList && <Card main title={listTitle} actions={manager && <Button variant="primary" icon={Plus} onClick={() => setModal({ type: 'branch' })}>Add Branch</Button>}>{metaBusy ? <Skeleton rows={2}/> : <BranchTable branches={meta.branches} role={role} kind={kind} onView={b => go(page, b.id)} onAdd={b => add(b.id)} onEdit={b => setModal({ type: 'branch', branch: b })} onDelete={b => setModal({ type: 'deleteBranch', branch: b })}/>}</Card>}
                {branch && <Card main title={`${branchName} ${noun}s`} actions={<>{exportButton}{canAdd(role, kind) && meta.branches.find(b => b.id === branch)?.active && <Button variant="primary" icon={Plus} onClick={() => add(branch)}>Add {noun}</Button>}</>}>
                    <div className="metrics" style={{ marginBottom: 16 }}><Metric name={`Total ${kind === 'payin' ? 'pay-in' : 'payout'}`} value={currency(kind === 'payin' ? result.summary.in : result.summary.out)} sub={`${kind === 'payin' ? result.summary.inCount : result.summary.outCount} recorded`} loading={busy}/>{kind === 'payout' && <Metric name="Commission" value={currency(result.summary.fee)} sub="Deducted from payouts" loading={busy}/>}<Metric name="Branch balance" value={currency(balance)} sub="Pay-in minus payout" tone="positive" loading={busy}/></div>
                    {table}
                </Card>}
                {history && <><Card main title={`Search ${pageLabel(page)}`}><form className="filters" onSubmit={search}><label>Amount<input inputMode="decimal" value={draft.amount} onChange={e => setDraft({ ...draft, amount: e.target.value })} placeholder="Enter Amount"/></label><label>Transaction Id<input maxLength={120} value={draft.reference} onChange={e => setDraft({ ...draft, reference: e.target.value })} placeholder="Enter Transaction Id"/></label><DateRange from={draft.from} to={draft.to} onChange={range => setDraft({ ...draft, ...range })}/><button className="primary">Search</button></form></Card>{filters && <Card title={pageLabel(page)} sub={busy ? 'Searching…' : `${result.count} records found`} actions={exportButton}>{table}</Card>}</>}
                {page === 'audit' && manager && <Card main title="Audit Log" sub="Latest 100 changes">{busy ? <Skeleton/> : <AuditTable rows={audit} onView={row => setModal({ type: 'audit', row })}/>}</Card>}
                <Suspense fallback={<Skeleton/>}>{page === 'settings' && <Appearance/>}{page === 'users' && role === 'admin' && <UsersPage currentUser={user} branches={meta.branches}/>}</Suspense>
            </div>
        </main>
        {toast && <div className="toast" role="status"><CheckCircle2 size={19}/>{toast}</div>}
        {modal?.type === 'entry' && <EntryForm {...modal} branches={meta.branches} students={meta.students} role={role} onClose={closeModal} onSaved={saved}/>}
        {modal?.type === 'branch' && manager && <BranchForm branch={modal.branch} onClose={closeModal} onSaved={saved}/>}
        {modal?.type === 'view' && <PaymentDetails row={modal.row} role={role} onClose={closeModal}/>}
        {(modal?.type === 'deleteEntry' || modal?.type === 'deleteBranch') && manager && <DeleteConfirm item={modal} onClose={closeModal} onDeleted={() => { closeModal(); setToast('Deleted successfully'); refresh(); }}/>}
        {modal?.type === 'audit' && <Modal title="Change details" onClose={closeModal}><h3>Before</h3><pre>{JSON.stringify(modal.row.before_data ?? null, null, 2)}</pre><h3>After</h3><pre>{JSON.stringify(modal.row.after_data ?? null, null, 2)}</pre></Modal>}
    </div>;
}
