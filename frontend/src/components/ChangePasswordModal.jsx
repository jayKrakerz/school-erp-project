import React, { useState } from 'react';
import { X } from 'lucide-react';
import { backendRequest } from '../services/apiClient';

export default function ChangePasswordModal({ backendUrl, token, onClose, onChanged }) {
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (form.next.length < 8) return setError('The new password must be at least 8 characters.');
    if (form.next !== form.confirm) return setError('The new passwords do not match.');
    setSaving(true);
    setError('');
    try {
      const result = await backendRequest(backendUrl, token, '/auth/change-password', {
        method: 'POST',
        body: { currentPassword: form.current, newPassword: form.next }
      });
      onChanged(result.token);
    } catch (requestError) {
      setError(requestError.message || 'The password was not changed. Please try again.');
      setSaving(false);
    }
  };

  const field = (key, label, autoComplete) => (
    <div className="form-group">
      <label htmlFor={`password-${key}`}>{label}</label>
      <input id={`password-${key}`} type="password" required autoComplete={autoComplete} autoFocus={key === 'current'}
        value={form[key]} onChange={event => setForm({ ...form, [key]: event.target.value })} />
    </div>
  );

  return (
    <div className="modal" role="presentation">
      <form className="modal-content card" role="dialog" aria-modal="true" aria-labelledby="change-password-title" style={{ maxWidth: '420px' }} onSubmit={submit}>
        <div className="flex-between mb-1">
          <h2 id="change-password-title" style={{ margin: 0 }}>Change Password</h2>
          <button type="button" className="btn btn-icon btn-secondary" aria-label="Close password dialog" onClick={onClose}><X size={18} aria-hidden="true" /></button>
        </div>
        {field('current', 'Current password', 'current-password')}
        {field('next', 'New password (at least 8 characters)', 'new-password')}
        {field('confirm', 'New password again', 'new-password')}
        {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: '13px' }}>{error}</p>}
        <div className="modal-actions mt-2">
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Change Password'}</button>
        </div>
      </form>
    </div>
  );
}
