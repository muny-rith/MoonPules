import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import { LIVE_TIME_SLOTS, normalizeLiveTimeWindow } from '../../../shared/utils/liveTimeWindows';
import './LiveTimeInput.css';

/**
 * Editable Live Time Window combobox:
 * Allows freely typing custom hours (e.g. "13:00-15:00") or picking one of the 3 standard shifts.
 */
export const LiveTimeInput = ({
  value = '',
  onChange,
  onOpenChange,
  placeholder = 'Time (e.g. 13:00-15:00)',
  disabled = false,
}) => {
  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;
  const [isOpen, setIsOpen] = useState(false);
  const [placement, setPlacement] = useState('bottom');

  const updateOpen = (nextOpen) => {
    setIsOpen(nextOpen);
    onOpenChangeRef.current?.(nextOpen);
  };

  useEffect(() => {
    const handleOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setIsOpen(false);
        onOpenChangeRef.current?.(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isOpen]);

  const handleToggleMenu = () => {
    if (disabled) return;
    if (!isOpen && wrapRef.current) {
      const rect = wrapRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      setPlacement(spaceBelow < 185 ? 'top' : 'bottom');
    }
    updateOpen(!isOpen);
  };

  const normalizedVal = normalizeLiveTimeWindow(value, 'live');

  return (
    <div ref={wrapRef} className="ui-live-time-wrap">
      <div className={`ui-live-time-control ${isOpen ? 'is-open' : ''} ${disabled ? 'is-disabled' : ''}`}>
        <input
          ref={inputRef}
          type="text"
          className="ui-live-time-input"
          value={value || ''}
          disabled={disabled}
          placeholder={placeholder}
          onChange={(e) => onChange?.(e.target.value)}
          onBlur={(e) => {
            const raw = e.target.value;
            const trimmed = raw.trim();
            if (trimmed !== raw) {
              onChange?.(trimmed);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' && !isOpen) {
              e.preventDefault();
              handleToggleMenu();
            } else if (e.key === 'Escape' && isOpen) {
              e.preventDefault();
              updateOpen(false);
            }
          }}
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          className="ui-live-time-toggle"
          onClick={handleToggleMenu}
          title="Choose preset shift or type custom time"
          aria-label="Toggle live time presets"
        >
          <ChevronDown
            size={15}
            style={{
              transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 0.15s ease',
            }}
          />
        </button>
      </div>

      {isOpen && !disabled && (
        <div className={`ui-live-time-menu is-${placement}`}>
          {LIVE_TIME_SLOTS.map((opt) => {
            const isSelected = normalizedVal === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                className={`ui-live-time-option ${isSelected ? 'is-selected' : ''}`}
                onClick={() => {
                  onChange?.(opt.value);
                  updateOpen(false);
                }}
              >
                <span className="ui-live-time-option-main">{opt.value}</span>
                <span className="ui-live-time-option-sub">{opt.fullRange}</span>
                {isSelected && <Check size={14} color="#2563eb" style={{ flexShrink: 0 }} />}
              </button>
            );
          })}
          <div className="ui-live-time-hint">
            Or type custom time (e.g. 13:00-15:00)
          </div>
        </div>
      )}
    </div>
  );
};
