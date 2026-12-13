import React, { useEffect, useState } from 'react';
import { Plus, ReceiptText, Trash2, Wallet } from 'lucide-react';
import MoneyInput from './ui/MoneyInput';
import { billExtras, billLines, billSection, classTermFee } from '../utils/fees';

const SECTIONS = [['preschool', 'Preschool'], ['primary', 'Primary'], ['jhs', 'JHS']];

export default function FeeSettings({ classes, feeConfig, feedingConfig, schoolInfo, currency, onSaveFee, onSaveFeeding, onSaveExtras }) {
  const [section, setSection] = useState('preschool');
  const [items, setItems] = useState([]);
  const [saving, setSaving] = useState(false);
  const saved = billExtras(schoolInfo, section);
  const savedKey = JSON.stringify(saved);

  useEffect(() => { setItems(JSON.parse(savedKey)); }, [savedKey, section]);

  const cleaned = items.map(item => ({ label: item.label.trim().toUpperCase(), amount: Number(item.amount) || 0 })).filter(item => item.label);
  const total = cleaned.reduce((sum, item) => sum + item.amount, 0);
  const sectionClasses = classes.filter(name => billSection(name) === section);
  const tooSmall = sectionClasses.filter(name => classTermFee(feeConfig, name) < total);
  const example = sectionClasses[0];
  const changed = JSON.stringify(cleaned) !== savedKey;
  const setItem = (index, change) => setItems(items.map((item, i) => i === index ? { ...item, ...change } : item));

  const save = async () => {
    setSaving(true);
    await onSaveExtras({ ...schoolInfo.billExtras, [section]: cleaned });
    setSaving(false);
  };

  return (
    <div className="animate-fade-in" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '24px', alignItems: 'start' }}>
      <div className="card">
        <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><Wallet size={20} aria-hidden="true" /> Fees by Class</h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '13px', margin: '4px 0 12px' }}>Changes save when you leave a box and apply to the current term.</p>
        <table className="table fee-table">
          <thead><tr><th>Class</th><th>Term fee ({currency})</th><th>Feeding a day ({currency})</th></tr></thead>
          <tbody>
            {classes.map(name => (
              <tr key={name}>
                <td><strong>{name}</strong></td>
                <td><MoneyInput aria-label={`Term fee for ${name}`} value={classTermFee(feeConfig, name)} onCommit={amount => onSaveFee(name, amount)} /></td>
                <td><MoneyInput aria-label={`Feeding fee per day for ${name}`} value={feedingConfig[name] ?? 5} onCommit={amount => onSaveFeeding(name, amount)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><ReceiptText size={20} aria-hidden="true" /> Bill on Report Cards</h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '13px', margin: '4px 0 12px' }}>List what is included in the term fee. Tuition is worked out as the rest, so the bill always adds up to the class fee.</p>
        <div className="toolbar-group" style={{ marginBottom: '14px' }}>
          {SECTIONS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={section === id} className={`btn ${section === id ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setSection(id)}>{label}</button>
          ))}
        </div>
        {items.length === 0 && <p style={{ fontSize: '13px', marginBottom: '10px' }}>Nothing listed: the card shows the whole fee as tuition.</p>}
        {items.map((item, index) => (
          <div key={index} style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
            <input aria-label={`Item ${index + 1} name`} placeholder="e.g. PTA" value={item.label} style={{ flex: 1, minWidth: 0 }} onChange={event => setItem(index, { label: event.target.value })} />
            <input aria-label={`Item ${index + 1} amount`} type="number" min="0" step="0.01" value={item.amount} style={{ width: '110px' }} onChange={event => setItem(index, { amount: event.target.value })} />
            <button type="button" className="btn btn-icon btn-secondary" aria-label={`Remove ${item.label || 'item'}`} onClick={() => setItems(items.filter((_, i) => i !== index))}><Trash2 size={16} aria-hidden="true" /></button>
          </div>
        ))}
        <button type="button" className="btn btn-secondary" onClick={() => setItems([...items, { label: '', amount: '' }])}><Plus size={16} aria-hidden="true" /> Add Item</button>
        {example && (
          <p style={{ fontSize: '13px', margin: '14px 0' }}>
            <strong>{example}:</strong> {billLines(classTermFee(feeConfig, example), cleaned).map(line => `${line.label} ${line.amount}`).join(' + ')} = {currency}{classTermFee(feeConfig, example).toFixed(2)}
          </p>
        )}
        {tooSmall.length > 0 && <p role="alert" style={{ color: 'var(--danger)', fontSize: '13px', marginBottom: '10px' }}>These items cost more than the whole term fee for {tooSmall.join(', ')}.</p>}
        <div><button type="button" className="btn btn-primary" disabled={!changed || saving || tooSmall.length > 0} onClick={save}>{saving ? 'Saving...' : 'Save Bill Items'}</button></div>
      </div>
    </div>
  );
}
