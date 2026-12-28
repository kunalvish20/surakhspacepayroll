import React from 'react';
import { Eye, Pencil, Plus, Trash2 } from 'lucide-react';
import { currency, dateTime, fee, canEdit, canAdd } from '../finance.js';
import { IconButton, Status, Empty } from './UI.jsx';

export const Table = ({ label, heads, dense, children }) => <div className="table-wrap"><table aria-label={label} className={dense ? 'dense' : ''}><thead><tr>{heads.map(h => <th scope="col" key={h} className={['Amount', 'Commission', 'Net paid'].includes(h) ? 'numeric' : undefined}>{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>;
export const Cell = ({ label, children, className }) => <td data-label={label} className={className}><div>{children}</div></td>;
export const accountNo = b => b.account_no || (b.account_last4 ? '•••• ' + b.account_last4 : '—');

export function BranchTable({ branches, role, kind, onView, onAdd, onEdit, onDelete }) {
    if (!branches.length) return <Empty title="No branches available" description="No branch is available for this account."/>;
    return <Table label="Branches" heads={['Branch name', 'Mobile', 'Bank', 'Account no.', 'UPI', 'Action']}>{branches.map(b => <tr key={b.id}>
        <Cell label="Branch name">{b.name}{!b.active && <small>Inactive</small>}</Cell>
        <Cell label="Mobile">{b.mobile || '—'}</Cell>
        <Cell label="Bank">{b.bank || '—'}</Cell>
        <Cell label="Account no.">{accountNo(b)}</Cell>
        <Cell label="UPI">{b.upi || '—'}</Cell>
        <Cell label="Action" className="action-cell"><div className="actions">
            <IconButton icon={Eye} tone="view" label={'View ' + b.name} onClick={() => onView(b)}/>
            {canAdd(role, kind) && b.active && <IconButton icon={Plus} tone="add" label={(kind === 'payout' ? 'Add settlement for ' : 'Add transaction for ') + b.name} onClick={() => onAdd(b)}/>}
            {canEdit(role) && <><IconButton icon={Pencil} tone="edit" label={'Edit ' + b.name} onClick={() => onEdit(b)}/><IconButton icon={Trash2} tone="delete" label={'Delete ' + b.name} onClick={() => onDelete(b)}/></>}
        </div></Cell>
    </tr>)}</Table>;
}

export function PaymentTable({ rows, kind, role, branches, onEdit, onDelete, onView }) {
    if (!rows.length) return <Empty description={role === 'student' ? 'No assigned payments match this view.' : 'Try another amount, transaction id or date range.'}/>;
    const payouts = kind === 'payout', payer = role !== 'student' && kind !== 'payout';
    const heads = ['Transaction id', 'Date', 'Branch', ...(kind ? [] : ['Type']), ...(payer ? ['Payer'] : []), 'Amount', ...(payouts ? ['Commission', 'Net paid'] : []), 'Status', 'Action'];
    return <Table label="Payment records" heads={heads} dense>{rows.map(r => {
        const charge = fee(r.amount_paise, r.commission_bps), out = r.kind === 'payout';
        return <tr key={r.id}>
            <Cell label="Transaction id"><button type="button" className="ref" onClick={() => onView(r)}>{r.reference}</button></Cell>
            <Cell label="Date">{dateTime(r.entry_at)}</Cell>
            <Cell label="Branch">{branches.find(b => b.id === r.branch_id)?.name || '—'}</Cell>
            {!kind && <Cell label="Type" className="nowrap">{out ? 'Payout' : 'Pay-in'}</Cell>}
            {payer && <Cell label="Payer">{r.payer_name || '—'}</Cell>}
            <Cell label="Amount" className="numeric money">{currency(r.amount_paise)}</Cell>
            {payouts && <><Cell label="Commission" className="numeric">{out ? <>{currency(charge)}<small>{r.commission_bps / 100}%</small></> : '—'}</Cell><Cell label="Net paid" className="numeric">{out ? currency(r.amount_paise - charge) : '—'}</Cell></>}
            <Cell label="Status"><Status value={r.status}/></Cell>
            <Cell label="Action" className="action-cell"><div className="actions"><IconButton icon={Eye} tone="view" label={'View ' + r.reference} onClick={() => onView(r)}/>{canEdit(role) && <><IconButton icon={Pencil} tone="edit" label={'Edit ' + r.reference} onClick={() => onEdit(r)}/><IconButton icon={Trash2} tone="delete" label={'Delete ' + r.reference} onClick={() => onDelete(r)}/></>}</div></Cell>
        </tr>;
    })}</Table>;
}

export function AuditTable({ rows, onView }) {
    if (!rows.length) return <Empty title="No changes yet" description="Recorded changes will appear here."/>;
    return <Table label="Audit log" heads={['User', 'Change', 'Record', 'Time', 'Action']}>{rows.map(a => <tr key={a.id}>
        <Cell label="User">{a.actor}</Cell><Cell label="Change">{a.action}</Cell><Cell label="Record">{a.entity}</Cell><Cell label="Time">{dateTime(a.created_at)}</Cell>
        <Cell label="Action" className="action-cell"><div className="actions"><IconButton icon={Eye} tone="view" label={'View change to ' + a.entity} onClick={() => onView(a)}/></div></Cell>
    </tr>)}</Table>;
}
