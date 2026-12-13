import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, GraduationCap, Undo2, X } from 'lucide-react';
import { backendRequest } from '../services/apiClient';
import { useFeedback } from '../context/FeedbackContext';
import { GRADUATED, nextTerm, suggestPromotions, termLabel } from '../utils/fees';
import Select from './ui/Select';

const people = (count) => `${count} student${count === 1 ? '' : 's'}`;

function Dialog({ title, onClose, children, footer, onSubmit }) {
  // Rendered at the top of the page: inside a card it would be clipped to the card.
  return createPortal(
    <div className="modal" role="presentation">
      <form className="modal-content card" role="dialog" aria-modal="true" aria-labelledby="term-dialog-title" onSubmit={event => { event.preventDefault(); onSubmit(); }}>
        <div className="flex-between mb-1">
          <h2 id="term-dialog-title" style={{ margin: 0 }}>{title}</h2>
          <button type="button" className="btn btn-icon btn-secondary" aria-label="Close dialog" onClick={onClose}><X size={18} aria-hidden="true" /></button>
        </div>
        {children}
        <div className="modal-actions mt-2"><button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>{footer}</div>
      </form>
    </div>,
    document.body
  );
}

export default function TermManager({ schoolInfo, students, balances, classes, money, backendUrl, token, onChanged }) {
  const { toast, confirm } = useFeedback();
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const [next, setNext] = useState({ term: '', academicYear: '' });
  const [moves, setMoves] = useState({});
  const [repeating, setRepeating] = useState([]);
  const [search, setSearch] = useState('');
  const lastEvent = schoolInfo.lastTermEvent;

  const inUse = [...new Set(students.map(student => student.class))].filter(Boolean)
    .sort((a, b) => classes.indexOf(a) - classes.indexOf(b));
  const nets = Object.values(balances).map(item => item.net);
  const owing = nets.filter(net => net > 0);
  const credit = nets.filter(net => net < 0);
  const sum = (list) => Math.abs(list.reduce((total, value) => total + value, 0));

  const openPromotion = () => {
    const suggested = suggestPromotions(classes);
    setMoves(Object.fromEntries(inUse.map(name => [name, suggested[name] || name])));
    setRepeating([]);
    setSearch('');
    setDialog('promote');
  };

  const send = async (action, body) => {
    setBusy(true);
    try {
      const result = await backendRequest(backendUrl, token, `/terms/${action}`, { method: 'POST', body: { ...body, lastEventId: lastEvent?.id || null } });
      await onChanged(result.schoolInfo);
      setDialog(null);
      return result.summary;
    } catch (error) {
      toast.error(error.message || 'Nothing was changed. Please try again.');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const start = async () => {
    const newYear = next.academicYear.trim() !== schoolInfo.academicYear;
    const summary = await send('start', { term: next.term, academicYear: next.academicYear.trim() });
    if (!summary) return;
    toast.success({ message: `${next.term} started. ${people(summary.owing)} carried forward ${money(summary.owed)} in unpaid fees.`, duration: 10000 });
    if (newYear) openPromotion();
  };

  const promote = async () => {
    const summary = await send('promote', { moves, repeating: repeating.map(student => student.id) });
    if (summary) toast.success({ message: `${people(summary.promoted)} promoted, ${summary.graduated} graduated, ${summary.repeating} repeating.`, duration: 10000 });
  };

  const undo = async () => {
    const isTerm = lastEvent.type === 'term';
    if (!await confirm({
      title: 'Undo this change?',
      message: isTerm
        ? `"${lastEvent.label}" will be reversed and the previous term reopened. Payments received since then are kept and count towards the reopened term. Arrears edited by hand since then go back to what they were.`
        : `"${lastEvent.label}" will be reversed and those students return to their old classes.`,
      confirmLabel: 'Undo'
    })) return;
    if (await send('undo', {})) toast.success('The change was undone.');
  };

  const matches = search.trim().length > 1
    ? students.filter(student => `${student.name} ${student.sid}`.toLowerCase().includes(search.trim().toLowerCase()) && !repeating.some(item => item.id === student.id)).slice(0, 6)
    : [];

  return (
    <div style={{ padding: '16px', border: '1px solid var(--border-color)', borderRadius: '14px', background: 'var(--bg-page)', marginBottom: '20px' }}>
      <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Current term</p>
      <p style={{ fontSize: '18px', fontWeight: 800 }}>{termLabel(schoolInfo) || 'Not set'}</p>
      <div className="toolbar-group" style={{ marginTop: '12px' }}>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => { setNext(nextTerm(schoolInfo)); setDialog('start'); }}><CalendarDays size={16} aria-hidden="true" /> Start New Term</button>
        <button type="button" className="btn btn-secondary" disabled={busy || !students.length} onClick={openPromotion}><GraduationCap size={16} aria-hidden="true" /> Promote Students</button>
      </div>
      {lastEvent && (
        <p style={{ fontSize: '13px', marginTop: '12px' }}>
          Last change: {lastEvent.label} ({new Date(lastEvent.at).toLocaleDateString()}).{' '}
          <button type="button" className="text-button" disabled={busy} onClick={undo}><Undo2 size={13} aria-hidden="true" /> Undo</button>
        </p>
      )}

      {dialog === 'start' && (
        <Dialog title="Start New Term" onClose={() => setDialog(null)} onSubmit={start}
          footer={<button type="submit" className="btn btn-primary" disabled={busy || !next.academicYear.trim()}>{busy ? 'Starting...' : `Close ${schoolInfo.term || 'Term'} and Start`}</button>}>
          <div className="form-group">
            <label htmlFor="next-term">New term</label>
            <Select id="next-term" value={next.term} onChange={event => setNext({ ...next, term: event.target.value })}>
              {['TERM 1', 'TERM 2', 'TERM 3'].map(term => <option key={term}>{term}</option>)}
            </Select>
          </div>
          <div className="form-group">
            <label htmlFor="next-year">Academic year</label>
            <input id="next-year" required maxLength={20} placeholder="e.g. 2026/2027" value={next.academicYear} onChange={event => setNext({ ...next, academicYear: event.target.value })} />
          </div>
          <h3 style={{ marginBottom: '6px' }}>What happens to fees</h3>
          <ul style={{ paddingLeft: '20px', fontSize: '14px', lineHeight: 1.7 }}>
            <li><strong>{people(owing.length)}</strong> still owe <strong>{money(sum(owing))}</strong>. It is added to their new term.</li>
            {credit.length > 0 && <li><strong>{people(credit.length)}</strong> overpaid by <strong>{money(sum(credit))}</strong>. It reduces their new term.</li>}
            <li>Everyone is then charged the new term's fee for their class.</li>
            <li>Payments and report cards from {termLabel(schoolInfo) || 'this term'} are kept.</li>
          </ul>
          <p style={{ fontSize: '13px', marginTop: '10px', color: 'var(--text-muted)' }}>Record every payment for the old term first. You can undo this if you need to.</p>
        </Dialog>
      )}

      {dialog === 'promote' && (
        <Dialog title="Promote Students" onClose={() => setDialog(null)} onSubmit={promote}
          footer={<button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Moving...' : 'Promote Students'}</button>}>
          <p style={{ fontSize: '14px', marginBottom: '12px' }}>Do this once a year, after starting {nextTerm({ term: 'TERM 3', academicYear: '' }).term}. Students are charged the fee of the class they move to for <strong>{termLabel(schoolInfo) || 'the current term'}</strong>.</p>
          <div style={{ display: 'grid', gap: '8px', marginBottom: '16px' }}>
            {inUse.map(name => (
              <div key={name} className="flex-between" style={{ gap: '10px' }}>
                <span><strong>{name}</strong> <small>({students.filter(student => student.class === name).length})</small></span>
                <Select aria-label={`Move ${name} to`} style={{ width: '190px' }} value={moves[name]} onChange={event => setMoves({ ...moves, [name]: event.target.value })}>
                  <option value={name}>Stay in {name}</option>
                  {classes.filter(option => option !== name).map(option => <option key={option} value={option}>{option}</option>)}
                  <option value={GRADUATED}>Graduate</option>
                </Select>
              </div>
            ))}
          </div>
          <div className="form-group">
            <label htmlFor="repeat-search">Students repeating their class</label>
            <input id="repeat-search" placeholder="Search by name or ID" value={search} onChange={event => setSearch(event.target.value)} />
          </div>
          {matches.map(student => (
            <button key={student.id} type="button" className="btn btn-secondary btn-block" style={{ justifyContent: 'space-between', marginBottom: '6px' }} onClick={() => { setRepeating([...repeating, student]); setSearch(''); }}>
              {student.name} <small>{student.class}</small>
            </button>
          ))}
          {repeating.map(student => (
            <p key={student.id} className="flex-between" style={{ fontSize: '14px', marginBottom: '4px' }}>
              <span>{student.name} stays in {student.class}</span>
              <button type="button" className="text-button" aria-label={`Promote ${student.name} after all`} onClick={() => setRepeating(repeating.filter(item => item.id !== student.id))}>Remove</button>
            </p>
          ))}
          <p style={{ fontSize: '13px', marginTop: '10px', color: 'var(--text-muted)' }}>Graduates leave the class lists but stay under Students &gt; Filter &gt; Graduates, with any fees they still owe.</p>
        </Dialog>
      )}
    </div>
  );
}
