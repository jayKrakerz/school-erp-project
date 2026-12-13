import React, { useEffect, useRef, useState } from 'react';

// Keeps what is typed ("150.") until the field is left, then reports a number rounded to 2 decimals.
export default function MoneyInput({ value, onCommit, ...props }) {
  const [text, setText] = useState(String(value ?? ''));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setText(String(value ?? ''));
  }, [value]);

  const commit = () => {
    focused.current = false;
    const amount = Math.max(0, Math.round((parseFloat(text) || 0) * 100) / 100);
    setText(String(amount));
    if (amount !== Number(value)) onCommit(amount);
  };

  return (
    <input {...props} type="number" min="0" step="0.01" inputMode="decimal" value={text}
      onFocus={() => { focused.current = true; }}
      onChange={event => setText(event.target.value)}
      onBlur={commit} />
  );
}
