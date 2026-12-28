import React, { useEffect, useRef } from 'react';
import { X, RefreshCw, ChevronLeft, ChevronRight, AlertCircle } from 'lucide-react';

export function BrandMark({ size = 30 }) {
    return <svg className="brand-mark" width={size} height={size} viewBox="0 0 30 30" fill="currentColor" aria-hidden="true"><rect x="3" y="16" width="6" height="11" rx="1.5"/><rect x="12" y="10" width="6" height="17" rx="1.5"/><rect x="21" y="3" width="6" height="24" rx="1.5"/></svg>;
}
export const Brand = () => <div className="brand"><BrandMark/><span>Surakshape</span></div>;

export function HouseIcon() {
    return <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true" style={{ color: 'var(--primary)' }}><path fill="currentColor" opacity=".38" d="M4.5 11 13 4.8 21.5 11v9.5A2.5 2.5 0 0 1 19 23H7a2.5 2.5 0 0 1-2.5-2.5z"/><path fill="currentColor" d="M10.5 23v-4a2.5 2.5 0 0 1 5 0v4zM18 3h3v6l-3-2.2z"/><path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="m2.2 11.8 10.8-8 10.8 8"/></svg>;
}
export function GearIcon() {
    return <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><g fill="var(--icon)"><circle cx="13" cy="13" r="8.6"/>{[0, 45, 90, 135].map(a => <rect key={a} x="9.8" y="1.4" width="6.4" height="23.2" rx="2" transform={`rotate(${a} 13 13)`}/>)}</g><circle cx="13" cy="13" r="3.6" fill="var(--icon-deep)"/></svg>;
}
export function Button({ icon: Icon, children, variant = 'secondary', ...props }) {
    return <button type="button" className={variant} {...props}>{Icon && <Icon size={16} aria-hidden="true"/>}{children}</button>;
}
export function IconButton({ icon: Icon, label, tone = '', ...props }) {
    return <button type="button" className={`icon-btn ${tone}`} aria-label={label} title={label} {...props}><Icon size={18} strokeWidth={1.75} aria-hidden="true"/></button>;
}
export function Card({ title, sub, actions, main, children }) {
    const Title = main ? 'h1' : 'h2';
    return <section className="card"><div className="card-head"><div><Title>{title}</Title>{sub && <p className="muted">{sub}</p>}</div>{actions && <div className="actions">{actions}</div>}</div>{children}</section>;
}
export function Modal({ title, onClose, children, busy = false }) {
    const ref = useRef(null), close = useRef(onClose);
    close.current = onClose;
    useEffect(() => {
        const dialog = ref.current, previous = document.activeElement, overflow = document.body.style.overflow;
        dialog.showModal();
        document.body.style.overflow = 'hidden';
        return () => {
            dialog.close();
            document.body.style.overflow = overflow;
            if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
        };
    }, []);
    return <dialog ref={ref} className="modal" aria-labelledby="dialog-title" onCancel={e => { e.preventDefault(); if (!busy) close.current(); }}><header><h2 id="dialog-title">{title}</h2><IconButton icon={X} label="Close dialog" disabled={busy} onClick={onClose}/></header><div className="modal-body">{children}</div></dialog>;
}
export const Status = ({ value }) => <span className={'status ' + value}>{value}</span>;
export const Empty = ({ title = 'No records found', description }) => <div className="empty"><h3>{title}</h3>{description && <p>{description}</p>}</div>;
export const Skeleton = ({ rows = 4 }) => <div className="skeleton" role="status" aria-label="Loading records">{Array.from({ length: rows }, (_, i) => <i key={i}/>)}</div>;
export const ErrorMessage = ({ message, onRetry }) => <div className="error" role="alert"><AlertCircle size={17}/><span>{message}</span>{onRetry && <Button icon={RefreshCw} onClick={onRetry}>Retry</Button>}</div>;
export const Metric = ({ name, value, sub, tone = '', loading }) => <div className={'metric ' + tone}><span>{name}</span>{loading ? <i/> : <strong>{value}</strong>}<small>{sub}</small></div>;
export function Pagination({ count, offset, limit, busy, onLimit, onOffset }) {
    return <div className="pagination"><label>Rows per page<select value={limit} onChange={e => onLimit(Number(e.target.value))}>{[10, 25, 50, 100].map(n => <option key={n}>{n}</option>)}</select></label><span className="pagination-count" aria-live="polite">{count ? offset + 1 : 0}–{Math.min(offset + limit, count)} of {count}</span><div className="actions"><IconButton icon={ChevronLeft} label="Previous page" disabled={!offset || busy} onClick={() => onOffset(Math.max(0, offset - limit))}/><span>{Math.floor(offset / limit) + 1} / {Math.max(1, Math.ceil(count / limit))}</span><IconButton icon={ChevronRight} label="Next page" disabled={offset + limit >= count || busy} onClick={() => onOffset(offset + limit)}/></div></div>;
}
