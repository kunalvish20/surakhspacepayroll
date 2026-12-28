import React, { useState } from 'react';
import { Monitor, Sun, Moon, Check } from 'lucide-react';
import { colors, getTheme, applyTheme } from '../theme.js';
import { Card } from './UI.jsx';

export default function Appearance() {
    const [theme, setTheme] = useState(getTheme);
    const change = (mode, color) => { setTheme({ mode, color }); applyTheme(mode, color); };
    return <Card main title="Appearance" sub="Saved on this device">
        <div className="settings-row" role="group" aria-label="Theme">{[['light', Sun], ['dark', Moon], ['system', Monitor]].map(([m, Icon]) => <button type="button" key={m} className={theme.mode === m ? 'chosen' : ''} aria-pressed={theme.mode === m} onClick={() => change(m, theme.color)}><Icon size={18}/>{m}{theme.mode === m && <Check size={16}/>}</button>)}</div>
        <h3 className="settings-title">Color</h3>
        <div className="settings-row" role="group" aria-label="Color">{colors.map(([name, c]) => <button type="button" key={c} className={theme.color === c ? 'chosen' : ''} aria-pressed={theme.color === c} onClick={() => change(theme.mode, c)}><span className="swatch" style={{ background: c }}/>{name}{theme.color === c && <Check size={16}/>}</button>)}</div>
    </Card>;
}
