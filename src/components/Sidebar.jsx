import React, { useEffect, useRef, useState } from 'react';
import { LogOut } from 'lucide-react';
import { roles } from '../finance.js';
import { BrandMark, HouseIcon, GearIcon } from './UI.jsx';

const staff = ['admin', 'principal', 'teacher'], managers = ['admin', 'principal'];
export const sections = [
    { title: 'Dashboards', links: [['home', 'Home'], ['payin', 'Transaction', staff], ['payout', 'Settlement', staff], ['payoutHistory', 'Settlement History', staff], ['payinHistory', 'Transaction History']] },
    { title: 'Settings', links: [['settings', 'Appearance'], ['audit', 'Audit Log', managers], ['users', 'Users', ['admin']]] },
];
export const pageLabel = page => sections.flatMap(s => s.links).find(l => l[0] === page)?.[1];

export default function Sidebar({ user, page, go, onLogout }) {
    const [menu, setMenu] = useState(false), account = useRef(null);
    useEffect(() => {
        if (!menu) return;
        const close = e => { if (e.type === 'keydown' ? e.key === 'Escape' : !account.current?.contains(e.target)) setMenu(false); };
        document.addEventListener('pointerdown', close);
        document.addEventListener('keydown', close);
        return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close); };
    }, [menu]);
    const settings = sections[1].links.some(l => l[0] === page), section = sections[settings ? 1 : 0];
    return <div className="sidebar">
        <div className="rail">
            <button type="button" className="rail-logo" aria-label="Surakshape home" onClick={() => go('home')}><BrandMark/></button>
            <button type="button" className={'rail-link ' + (settings ? '' : 'active')} aria-label="Dashboards" title="Dashboards" onClick={() => go('home', '', true)}><HouseIcon/></button>
            <div className="rail-bottom">
                <button type="button" className={'rail-link ' + (settings ? 'active' : '')} aria-label="Settings" title="Settings" onClick={() => go('settings', '', true)}><GearIcon/></button>
                <div ref={account}>
                    <button type="button" className="avatar" aria-label={`Account: ${user.display_name}`} aria-expanded={menu} onClick={() => setMenu(!menu)}>{user.display_name.slice(0, 2).toUpperCase()}</button>
                    {menu && <div className="account-menu"><div><strong>{user.display_name}</strong><small>{roles[user.role]}</small></div><button type="button" onClick={onLogout}><LogOut size={17}/>Sign out</button></div>}
                </div>
            </div>
        </div>
        <div className="nav-panel"><h2>{section.title}</h2><nav aria-label={section.title}>{section.links.filter(l => !l[2] || l[2].includes(user.role)).map(([key, label]) => <button type="button" key={key} className={page === key ? 'active' : ''} aria-current={page === key ? 'page' : undefined} onClick={() => go(key)}>{label}</button>)}</nav></div>
    </div>;
}
