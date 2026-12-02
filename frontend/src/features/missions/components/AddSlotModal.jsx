import React, { useState, useEffect, useMemo } from 'react';
import { Plus, AlertCircle } from 'lucide-react';
import { Modal, ModalHeader, ModalBody, ModalFooter, Button, Select, Input, DatePicker } from '../../../shared/components/ui';
import { useCalendarSlots } from '../../../shared/hooks/queries';
import {
  isLiveContentType,
  normalizeLiveTimeWindow,
  pickNextLiveTimeForDay,
} from '../../../shared/utils/liveTimeWindows';
import { LiveTimeInput } from './LiveTimeInput';

export const AddSlotModal = ({
  isOpen,
  onClose,
  onSave,
  brandId,
  brandName,
  month,
  year,
  initialDate = '',
}) => {
  const getDefaultDate = () => {
    if (initialDate) return initialDate;
    const mStr = String(month).padStart(2, '0');
    const today = new Date();
    const isCurrentMonth = today.getMonth() + 1 === month && today.getFullYear() === year;
    const dayStr = isCurrentMonth ? String(today.getDate()).padStart(2, '0') : '01';
    return `${year}-${mStr}-${dayStr}`;
  };

  const [plannedDate, setPlannedDate] = useState(getDefaultDate());
  const [contentType, setContentType] = useState('photo');
  const [timeWindow, setTimeWindow] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const { data: allMonthSlots = [] } = useCalendarSlots('all', month, year);

  const pickLiveDefault = (dateStr) => {
    const daySlots = (allMonthSlots || []).filter((s) => (s.planned_date_str || '') === dateStr);
    return pickNextLiveTimeForDay(daySlots);
  };

  const formatOptions = useMemo(() => [
    { value: 'photo', label: '🖼️ Poster' },
    { value: 'live', label: '🎥 Live' },
    { value: 'video', label: '🎬 Video' },
  ], []);

  const padM = String(month).padStart(2, '0');
  const lastDay = new Date(year, month, 0).getDate();
  const minDate = `${year}-${padM}-01`;
  const maxDate = `${year}-${padM}-${String(lastDay).padStart(2, '0')}`;

  useEffect(() => {
    if (isOpen) {
      setPlannedDate(getDefaultDate());
      setContentType('photo');
      setTimeWindow('');
      setNotes('');
      setError(null);
    }
  }, [isOpen, initialDate, month, year]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!plannedDate) {
      setError('Please choose a valid date');
      return;
    }
    try {
      setSaving(true);
      setError(null);
      await onSave({
        brand_id: brandId,
        brand_name: brandName,
        month,
        year,
        planned_date: plannedDate,
        content_type: contentType,
        time_window: isLiveContentType(contentType)
          ? normalizeLiveTimeWindow(timeWindow, 'live') || pickLiveDefault(plannedDate)
          : '',
        notes,
      });
      onClose();
    } catch (err) {
      setError(err?.response?.data?.error || err.message || 'Failed to add deliverable');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="sm"
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column' }}>
        <ModalHeader
          title={
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Plus size={16} color="#2563eb" />
              <span>Add Scheduled Deliverable</span>
            </div>
          }
          description={brandName ? `For brand: ${brandName}` : undefined}
          onClose={onClose}
        />

        <ModalBody style={{ padding: '18px 20px', minHeight: '360px' }}>
          {error && (
            <div
              style={{
                padding: '8px 12px',
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '8px',
                color: '#b91c1c',
                fontSize: '12px',
                marginBottom: '14px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <AlertCircle size={14} />
              <span>{error}</span>
            </div>
          )}

          {/* Date Picker using Global Custom DatePicker */}
          <div style={{ marginBottom: '14px' }}>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
              Deliverable Date
            </label>
            <DatePicker
              value={plannedDate}
              min={minDate}
              max={maxDate}
              onChange={(e) => {
                const val = e && typeof e === 'object' && 'target' in e ? e.target.value : e;
                setPlannedDate(val);
              }}
              required
            />
          </div>

          {/* Deliverable Format using Global Select */}
          <div style={{ marginBottom: '14px' }}>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
              Content Format
            </label>
            <Select
              value={contentType}
              options={formatOptions}
              onChange={(val) => {
                const value = val && typeof val === 'object' && 'target' in val ? val.target.value : val;
                setContentType(value);
                if (isLiveContentType(value)) {
                  setTimeWindow((prev) => normalizeLiveTimeWindow(prev, 'live') || pickLiveDefault(plannedDate));
                } else {
                  setTimeWindow('');
                }
              }}
              placeholder="Select format..."
            />
          </div>

          {/* Time Window: editable custom time or 3 presets; disabled for Photo & Video */}
          <div style={{ marginBottom: '14px' }}>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
              Time Window
            </label>
            {isLiveContentType(contentType) ? (
              <LiveTimeInput
                value={timeWindow}
                onChange={(val) => setTimeWindow(val)}
                placeholder="Select shift or type (e.g. 13:00-15:00)"
              />
            ) : (
              <Input
                type="text"
                placeholder="No fixed time"
                value=""
                disabled
                className="m-0"
                style={{
                  height: '38px',
                  backgroundColor: '#f8fafc',
                  color: '#94a3b8',
                  cursor: 'not-allowed',
                }}
              />
            )}
          </div>

          {/* Notes using Global Input */}
          <div style={{ marginBottom: '6px' }}>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
              Campaign Deliverable Notes
            </label>
            <Input
              type="text"
              placeholder="e.g. Promotional poster, Live product demonstration"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="m-0"
              style={{ height: '38px' }}
            />
          </div>
        </ModalBody>

        <ModalFooter>
          <Button
            variant="outline"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={saving}
            disabled={saving}
          >
            Schedule Deliverable
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
};