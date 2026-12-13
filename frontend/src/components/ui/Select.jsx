import React, { Children, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';

// A drop-in replacement for <select>: same props, same <option>/<optgroup>
// children, and onChange still receives { target: { value, name, id } }.
const SEARCH_FROM = 10;

const textOf = (node) => Children.toArray(node).map(child => typeof child === 'object' ? textOf(child.props?.children) : String(child)).join('');

const readOptions = (children, group = '') => Children.toArray(children).flatMap(child => {
  if (!child?.props) return [];
  if (child.type === 'optgroup') return readOptions(child.props.children, child.props.label);
  if (child.type !== 'option') return readOptions(child.props.children, group);
  const label = textOf(child.props.children);
  return [{ value: String(child.props.value ?? label), label, group, disabled: Boolean(child.props.disabled) }];
});

export default function Select({ children, value, defaultValue, onChange, name, id, required, disabled, className = '', style, ...props }) {
  const options = useMemo(() => readOptions(children), [children]);
  const controlled = value !== undefined;
  const [inner, setInner] = useState(() => String(defaultValue ?? options[0]?.value ?? ''));
  const current = controlled ? String(value ?? '') : inner;
  const selected = options.find(option => option.value === current);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(-1);
  const [place, setPlace] = useState(null);
  const triggerRef = useRef(null);
  const popupRef = useRef(null);
  const searchRef = useRef(null);
  const typed = useRef({ text: '', at: 0 });
  const listId = useId();

  const searchable = options.length >= SEARCH_FROM;
  const shown = query.trim() ? options.filter(option => option.label.toLowerCase().includes(query.trim().toLowerCase())) : options;
  const longest = options.reduce((text, option) => option.label.length > text.length ? option.label : text, '');

  const show = () => {
    if (disabled) return;
    triggerRef.current?.focus(); // Safari doesn't focus a button when it is clicked
    setQuery('');
    setActive(Math.max(0, options.findIndex(option => option.value === current)));
    setOpen(true);
  };
  const hide = (refocus = true) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  };
  const choose = (option) => {
    if (!option || option.disabled) return;
    hide();
    if (option.value === current) return;
    if (!controlled) setInner(option.value);
    const target = { value: option.value, name, id };
    onChange?.({ target, currentTarget: target });
  };
  const move = (from, step) => {
    for (let index = from; index >= 0 && index < shown.length; index += step) {
      if (!shown[index].disabled) return setActive(index);
    }
  };

  useLayoutEffect(() => {
    if (!open) return undefined;
    const update = () => {
      const box = triggerRef.current?.getBoundingClientRect();
      if (!box) return;
      const gap = 6;
      const edge = 8;
      const below = window.innerHeight - box.bottom - gap - edge;
      const above = box.top - gap - edge;
      const upwards = below < 220 && above > below;
      const width = Math.min(Math.max(box.width, 180), window.innerWidth - edge * 2);
      setPlace({
        width,
        left: Math.min(Math.max(edge, box.left), window.innerWidth - width - edge),
        maxHeight: Math.min(340, upwards ? above : below),
        ...(upwards ? { bottom: window.innerHeight - box.top + gap } : { top: box.bottom + gap })
      });
    };
    update();
    const onScroll = event => { if (!popupRef.current?.contains(event.target)) update(); };
    const onPointerDown = event => {
      if (!popupRef.current?.contains(event.target) && !triggerRef.current?.contains(event.target)) hide(false);
    };
    window.addEventListener('resize', update);
    window.addEventListener('scroll', onScroll, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', onScroll, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
      setPlace(null);
    };
  }, [open]);

  useEffect(() => {
    // Only once the list is placed: a hidden box can't take focus. On touch screens
    // it would bring the keyboard up over the list, so leave it for the person to tap.
    if (open && place && searchable && !window.matchMedia('(pointer: coarse)').matches) searchRef.current?.focus({ preventScroll: true });
  }, [open, place === null]);

  useEffect(() => {
    if (open) popupRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [open, active, place === null]);

  const onKeyDown = (event) => {
    const { key } = event;
    const printable = key.length === 1 && key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey;
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(key)) { event.preventDefault(); show(); }
      else if (printable) { show(); if (searchable) { event.preventDefault(); setQuery(key); setActive(0); } else jumpTo(key); }
      return;
    }
    if (key === 'Escape') { event.preventDefault(); event.stopPropagation(); hide(); } // close this list, not the dialog around it
    else if (key === 'Tab') hide();
    else if (key === 'Enter' || (key === ' ' && event.target !== searchRef.current)) { event.preventDefault(); choose(shown[active]); }
    else if (key === 'ArrowDown') { event.preventDefault(); move(active + 1, 1); }
    else if (key === 'ArrowUp') { event.preventDefault(); move(active - 1, -1); }
    else if (key === 'Home' && event.target !== searchRef.current) { event.preventDefault(); move(0, 1); }
    else if (key === 'End' && event.target !== searchRef.current) { event.preventDefault(); move(shown.length - 1, -1); }
    else if (printable && !searchable) jumpTo(key);
    else if (printable && event.target !== searchRef.current) searchRef.current?.focus();
  };

  const jumpTo = (key) => {
    const now = Date.now();
    typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : '') + key.toLowerCase(), at: now };
    const index = options.findIndex(option => !option.disabled && option.label.toLowerCase().startsWith(typed.current.text));
    if (index >= 0) setActive(index);
  };

  const activeId = open && shown[active] ? `${listId}-${active}` : undefined;

  return (
    <>
      <button {...props} ref={triggerRef} id={id} type="button" role="combobox" disabled={disabled}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined} aria-activedescendant={activeId}
        aria-required={required || undefined} data-value={current}
        className={`select-trigger ${className}`} style={style}
        onClick={() => open ? hide() : show()} onKeyDown={onKeyDown}>
        <span className="select-label">
          <span>{selected?.label ?? (current || options[0]?.label || '')}</span>
          {/* Holds the width of the longest choice, so the box doesn't resize as the choice changes. */}
          <span className="select-sizer" aria-hidden="true">{longest}</span>
        </span>
        <ChevronDown className="select-arrow" size={16} aria-hidden="true" />
      </button>
      {(name || required) && (
        <input className="select-native" tabIndex={-1} aria-hidden="true" name={name} required={required} value={current}
          onChange={() => {}} onFocus={() => triggerRef.current?.focus()} />
      )}
      {open && createPortal(
        <div ref={popupRef} className="select-popup" style={place || { visibility: 'hidden' }} onKeyDown={onKeyDown}
          onClick={event => event.stopPropagation()}>
          {searchable && (
            <div className="select-search">
              <Search size={15} aria-hidden="true" />
              <input ref={searchRef} type="text" aria-label="Search options" aria-controls={listId} aria-activedescendant={activeId}
                placeholder="Search" value={query} onChange={event => { setQuery(event.target.value); setActive(0); }} />
            </div>
          )}
          <ul id={listId} role="listbox" aria-label={props['aria-label'] || 'Options'}>
            {shown.map((option, index) => (
              <React.Fragment key={`${option.group}-${option.value}-${index}`}>
                {option.group && option.group !== shown[index - 1]?.group && <li role="presentation" className="select-group">{option.group}</li>}
                <li id={`${listId}-${index}`} role="option" aria-selected={option.value === current} aria-disabled={option.disabled || undefined}
                  data-active={index === active} data-value={option.value} className="select-option"
                  onPointerMove={() => { if (index !== active && !option.disabled) setActive(index); }}
                  onPointerDown={event => event.preventDefault()} onClick={() => choose(option)}>
                  <span>{option.label}</span>
                  {option.value === current && <Check size={16} aria-hidden="true" />}
                </li>
              </React.Fragment>
            ))}
            {!shown.length && <li role="presentation" className="select-group">No matches</li>}
          </ul>
        </div>,
        document.body
      )}
    </>
  );
}
