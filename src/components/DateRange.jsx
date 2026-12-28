import React, { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { isoDate, daysInMonth } from '../dates.js';
import { IconButton } from './UI.jsx';

export default function DateRange({ from, to, onChange }) {
    const [open, setOpen] = useState(false), [start, setStart] = useState(null), [month, setMonth] = useState(() => to.split('-').map(Number).slice(0, 2));
    const box = useRef(null), trigger = useRef(null);
    const close = () => { setOpen(false); setStart(null); };
    useEffect(() => {
        if (!open) return;
        const outside = e => { if (!box.current?.contains(e.target)) close(); };
        const escape = e => { if (e.key === 'Escape') { close(); trigger.current?.focus(); } };
        document.addEventListener('pointerdown', outside);
        document.addEventListener('keydown', escape);
        return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
    }, [open]);
    const [y, m] = month, a = start || from, b = start || to;
    const shift = n => { const d = new Date(Date.UTC(y, m - 1 + n, 1)); setMonth([d.getUTCFullYear(), d.getUTCMonth() + 1]); };
    const pick = day => {
        if (!start) return setStart(day);
        onChange(day < start ? { from: day, to: start } : { from: start, to: day });
        close();
        trigger.current?.focus();
    };
    const lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    return <div className="date-range" ref={box}>
        <button type="button" ref={trigger} className="date-trigger" aria-expanded={open} aria-label={`Date range, ${from} to ${to}`} onClick={() => { if (open) return close(); setMonth(to.split('-').map(Number).slice(0, 2)); setOpen(true); }}><Calendar size={18} strokeWidth={1.75}/>{from} to {to}</button>
        {open && <div className="calendar" role="group" aria-label="Choose date range">
            <header><IconButton icon={ChevronLeft} label="Previous month" onClick={() => shift(-1)}/><span aria-live="polite">{new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</span><IconButton icon={ChevronRight} label="Next month" onClick={() => shift(1)}/></header>
            <div className="calendar-grid">{['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => <span key={d}>{d}</span>)}{Array.from({ length: daysInMonth(y, m) }, (_, i) => {
                const day = isoDate(y, m, i + 1), edge = day === a || day === b;
                return <button type="button" key={day} aria-label={day} aria-pressed={edge} className={edge ? 'edge' : day > a && day < b ? 'in' : ''} style={i ? undefined : { gridColumnStart: lead + 1 }} onClick={() => pick(day)}>{i + 1}</button>;
            })}</div>
            <p>{start ? 'Now choose the end date' : 'Choose the start date'}</p>
        </div>}
    </div>;
}
