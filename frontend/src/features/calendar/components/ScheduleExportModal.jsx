import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  FileText,
  Calendar as CalendarIcon,
  Image as ImageIcon,
  Layers,
  Users,
  CheckSquare,
  Square,
  Globe,
  X,
} from 'lucide-react';
import logo from '../../../assets/logo.png';
import { Modal, Button, ScaledPreviewPage } from '../../../shared/components/ui';
import { usePreviewScale } from '../../../shared/hooks/usePreviewScale';
import { resolveMediaUrl } from '../../../shared/utils/mediaUrl';
import {
  formatLiveBadgeParts,
  isLiveContentType,
  sortDaySlots,
} from '../../../shared/utils/liveTimeWindows';
import {
  KHMER_MONTHS,
  ENGLISH_MONTHS,
  ENGLISH_SHORT_MONTHS,
  sanitizePdfFilename,
  exportElementsToPdf,
  exportElementsToImages,
} from '../../../shared/utils/pdfExport';
import { useToast } from '../../../shared/context/ToastContext';
import './ScheduleExportModal.css';

const WEEKDAYS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAYS_KH = ['ចន្ទ', 'អង្គារ', 'ពុធ', 'ព្រហស្បតិ៍', 'សុក្រ', 'សៅរ៍', 'អាទិត្យ'];

const COPY = {
  en: {
    clientTitle: 'CONTENT & LIVE SCHEDULE',
    masterTitle: 'MASTER CONTENT & LIVE SCHEDULE',
    periodPrefix: 'Period:',
    clientLabel: 'Client:',
    clientKicker: 'Client',
    masterKicker: 'Internal Team Schedule',
    masterClientLabel: 'All Contracted Brands',
    summaryTotal: 'Total Planned',
    summaryTotalShort: 'Total',
    summaryPoster: 'Posters',
    summaryLive: 'Live Streams',
    summaryVideo: 'Short Videos',
    calendarOverview: 'Monthly Calendar Overview',
    scheduleDetails: 'Schedule Details',
    colNo: '#',
    colDate: 'Date',
    colFormat: 'Format',
    colTime: 'Time Window',
    colTopic: 'Topic / Note',
    colStatus: 'Status',
    noTime: '—',
    formatLive: 'Live Stream',
    formatPhoto: 'Poster',
    formatVideo: 'Short Video',
    formatStatus: 'Status',
    statusDone: 'Done',
    statusScheduled: 'Scheduled',
    statusPlanned: 'Planned',
    liveTag: 'LIVE',
    preparedBy: 'Prepared by Chhorlyka Baby & Mom',
    pageOf: (p, total) => `Page ${p} of ${total}`,
    noItems: 'No scheduled deliverables for this month.',
  },
  kh: {
    clientTitle: 'កាលវិភាគផលិត និងផ្សាយផ្ទាល់',
    masterTitle: 'កាលវិភាគរួមប្រចាំខែ (គ្រប់ម៉ាកផលិតផល)',
    periodPrefix: 'រយៈពេល ៖',
    clientLabel: 'ម៉ាកផលិតផល ៖',
    clientKicker: 'ម៉ាកផលិតផល',
    masterKicker: 'កាលវិភាគរួមសម្រាប់ក្រុមការងារ',
    masterClientLabel: 'គ្រប់ម៉ាកផលិតផលទាំងអស់',
    summaryTotal: 'សរុបផែនការ',
    summaryTotalShort: 'សរុប',
    summaryPoster: 'រូបភាព (Poster)',
    summaryLive: 'ផ្សាយផ្ទាល់ (Live)',
    summaryVideo: 'វីដេអូ (Video)',
    calendarOverview: 'ទិដ្ឋភាពប្រតិទិនប្រចាំខែ',
    scheduleDetails: 'តារាងកាលវិភាគលម្អិត',
    colNo: 'ល.រ',
    colDate: 'កាលបរិច្ឆេទ',
    colFormat: 'ប្រភេទ',
    colTime: 'ម៉ោង',
    colTopic: 'ប្រធានបទ / កំណត់ចំណាំ',
    colStatus: 'ស្ថានភាព',
    noTime: '—',
    formatLive: 'ផ្សាយផ្ទាល់ (Live)',
    formatPhoto: 'រូបភាព (Poster)',
    formatVideo: 'វីដេអូ',
    formatStatus: 'អត្ថបទ',
    statusDone: 'រួចរាល់',
    statusScheduled: 'បានកំណត់',
    statusPlanned: 'គ្រោងទុក',
    liveTag: 'LIVE',
    preparedBy: 'រៀបចំដោយ Chhorlyka Baby & Mom',
    pageOf: (p, total) => `ទំព័រ ${p} / ${total}`,
    noItems: 'មិនទាន់មានកាលវិភាគសម្រាប់ខែនេះទេ។',
  },
};

const buildMonthGridCells = (monthNumber, yearNumber) => {
  const firstDay = new Date(yearNumber, monthNumber - 1, 1);
  const lastDay = new Date(yearNumber, monthNumber, 0);
  const startDow = firstDay.getDay();
  const leading = startDow === 0 ? 6 : startDow - 1;
  const prevMonthLast = new Date(yearNumber, monthNumber - 1, 0).getDate();

  const cells = [];
  for (let i = leading - 1; i >= 0; i--) {
    const day = prevMonthLast - i;
    const d = new Date(yearNumber, monthNumber - 2, day);
    const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    cells.push({ day, dateKey, isCurrentMonth: false });
  }
  for (let day = 1; day <= lastDay.getDate(); day++) {
    const dateKey = `${yearNumber}-${String(monthNumber).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    cells.push({ day, dateKey, isCurrentMonth: true });
  }
  const targetLen = cells.length > 35 ? 42 : 35;
  let nextDay = 1;
  while (cells.length < targetLen) {
    const d = new Date(yearNumber, monthNumber, nextDay++);
    const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    cells.push({ day: d.getDate(), dateKey, isCurrentMonth: false });
  }
  return cells;
};

const getFormatVariant = (contentType) => {
  const t = String(contentType || '').toLowerCase();
  if (t === 'live') return 'live';
  if (t === 'video' || t === 'reel') return 'video';
  return 'photo';
};

const formatRowDate = (dateStr, lang) => {
  if (!dateStr) return '—';
  const d = new Date(`${dateStr}T00:00:00`);
  if (isNaN(d.getTime())) return dateStr;
  const dow = d.getDay();
  const monIdx = dow === 0 ? 6 : dow - 1;
  const dd = String(d.getDate()).padStart(2, '0');
  if (lang === 'kh') {
    return `${WEEKDAYS_KH[monIdx]} ${dd} ${KHMER_MONTHS[d.getMonth()]}`;
  }
  return `${WEEKDAYS_EN[monIdx]}, ${ENGLISH_SHORT_MONTHS[d.getMonth()]} ${dd}`;
};

const getSlotDisplayStatus = (slot, t) => {
  const s = String(slot.computed_status || slot.slot_status || '').toLowerCase();
  if (s === 'completed' || s === 'compensated' || slot.linked_post?.status === 'published') {
    return { label: t.statusDone, variant: 'done' };
  }
  if (s === 'scheduled' || slot.linked_post?.status === 'scheduled') {
    return { label: t.statusScheduled, variant: 'scheduled' };
  }
  return { label: t.statusPlanned, variant: 'planned' };
};

const sortSlotsChronological = (slots = []) => {
  const byDate = new Map();
  (slots || []).forEach((s) => {
    const key = s.planned_date_str || '';
    if (!byDate.has(key)) byDate.set(key, []);
    byDate.get(key).push(s);
  });
  const orderedDates = [...byDate.keys()].sort();
  return orderedDates.flatMap((d) => sortDaySlots(byDate.get(d)));
};

const splitPortraitRows = (rows) => {
  const firstPageLimit = 10;
  const nextPageLimit = 22;
  if (rows.length <= firstPageLimit) {
    return [{ pageIndex: 0, rows }];
  }
  const chunks = [{ pageIndex: 0, rows: rows.slice(0, firstPageLimit) }];
  for (let i = firstPageLimit; i < rows.length; i += nextPageLimit) {
    chunks.push({ pageIndex: chunks.length, rows: rows.slice(i, i + nextPageLimit) });
  }
  return chunks;
};

const buildSchedulePages = ({
  brandInfo,
  slots,
  monthNumber,
  yearNumber,
  layoutMode,
  isMasterMode,
  lang,
  showStatus,
  showNotes,
}) => {
  const t = COPY[lang] || COPY.en;
  const periodLabel =
    lang === 'kh'
      ? `ខែ ${KHMER_MONTHS[monthNumber - 1]} ${yearNumber}`
      : `${ENGLISH_MONTHS[monthNumber - 1]} ${yearNumber}`;

  const sortedSlots = sortSlotsChronological(slots);

  const slotsByDate = new Map();
  sortedSlots.forEach((s) => {
    const k = s.planned_date_str || '';
    if (!slotsByDate.has(k)) slotsByDate.set(k, []);
    slotsByDate.get(k).push(s);
  });

  const monthCells = buildMonthGridCells(monthNumber, yearNumber);
  const weekRows = Math.ceil(monthCells.length / 7);

  const counts = {
    total: sortedSlots.length,
    live: sortedSlots.filter((s) => getFormatVariant(s.content_type) === 'live').length,
    photo: sortedSlots.filter((s) => getFormatVariant(s.content_type) === 'photo').length,
    video: sortedSlots.filter((s) => getFormatVariant(s.content_type) === 'video').length,
  };

  const now = new Date();
  const generatedStr =
    lang === 'kh'
      ? `${String(now.getDate()).padStart(2, '0')} ${KHMER_MONTHS[now.getMonth()]} ${now.getFullYear()}`
      : `${ENGLISH_SHORT_MONTHS[now.getMonth()]} ${now.getDate()}, ${now.getFullYear()}`;

  const weekdays = lang === 'kh' ? WEEKDAYS_KH : WEEKDAYS_EN;
  const formatLabel = (contentType) => {
    const v = getFormatVariant(contentType);
    if (v === 'live') return t.formatLive;
    if (v === 'video') return t.formatVideo;
    return t.formatPhoto;
  };

  const renderHeader = (compact = false) => (
    <div className={`sched-t4-header ${compact ? 'is-compact' : ''}`}>
      <div className="sched-t4-logos">
        <img
          src={logo}
          alt="Agency Logo"
          className="sched-t4-agency-logo"
        />
        <div className="sched-t4-logo-divider" />
        <div className="sched-t4-client-lockup">
          {!isMasterMode && brandInfo?.logoUrl && (
            <img
              crossOrigin="anonymous"
              src={resolveMediaUrl(brandInfo.logoUrl)}
              alt={brandInfo.name}
              className="sched-t4-client-logo"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          )}
          <div className="sched-t4-client-text">
            <span className="sched-t4-client-kicker">
              {isMasterMode ? t.masterKicker : t.clientKicker}
            </span>
            <span className="sched-t4-client-name">
              {isMasterMode ? t.masterClientLabel : brandInfo?.name || 'Client'}
            </span>
          </div>
        </div>
      </div>

      <div className="sched-t4-title-wrap">
        <span className="sched-t4-eyebrow">
          {isMasterMode ? t.masterTitle : t.clientTitle}
        </span>
        <h3 className="sched-t4-month">{periodLabel}</h3>
        <div className="sched-t4-summary-text">
          <span style={{ color: '#be123c', fontWeight: 700 }}>
            {counts.live} {t.summaryLive}
          </span>
          <span className="sched-t4-sep">·</span>
          <span style={{ color: '#1d4ed8', fontWeight: 700 }}>
            {counts.photo} {t.summaryPoster}
          </span>
          {counts.video > 0 && (
            <>
              <span className="sched-t4-sep">·</span>
              <span style={{ color: '#7e22ce', fontWeight: 700 }}>
                {counts.video} {t.summaryVideo}
              </span>
            </>
          )}
          <span className="sched-t4-sep">·</span>
          <span style={{ color: '#334155', fontWeight: 700 }}>
            {counts.total} {t.summaryTotalShort}
          </span>
        </div>
      </div>
    </div>
  );

  // Layout B (Landscape Full Month Calendar: Template 4 Header + Template 2 Body) — also used for Master Calendar
  if (layoutMode === 'calendar' || isMasterMode) {
    return [
      <div key="land-1" className="sched-a4-page is-landscape">
        {renderHeader(false)}

        <div className="sched-land-grid-wrap">
          <div className="sched-land-weekdays">
            {weekdays.map((wd) => (
              <div key={wd}>{wd.toUpperCase()}</div>
            ))}
          </div>
          <div
            className="sched-land-days"
            style={{ gridTemplateRows: `repeat(${weekRows}, minmax(0, 1fr))` }}
          >
            {monthCells.map((cell, idx) => {
              const cellSlots = cell.isCurrentMonth ? slotsByDate.get(cell.dateKey) || [] : [];
              const isWeekend = idx % 7 >= 5;

              if (isMasterMode) {
                const maxChips = 5;
                const visible = cellSlots.slice(0, maxChips);
                const overflowCount = cellSlots.length - visible.length;

                return (
                  <div
                    key={`${cell.dateKey}-${idx}`}
                    className={`sched-land-cell sched-master-cell ${!cell.isCurrentMonth ? 'is-other' : isWeekend ? 'is-weekend' : ''}`}
                  >
                    <div className="sched-land-day-num">
                      {cell.day < 10 ? `0${cell.day}` : cell.day}
                    </div>
                    {visible.map((s) => {
                      const variant = getFormatVariant(s.content_type);
                      const isLive = isLiveContentType(s.content_type);
                      const { code, shortRange } = formatLiveBadgeParts(s.time_window);
                      const rightTag = isLive
                        ? shortRange
                          ? shortRange.replace(`${code} `, '')
                          : ''
                        : variant === 'video'
                          ? 'VID'
                          : 'POST';

                      return (
                        <div key={s.id} className={`sched-land-chip is-${variant}`}>
                          <span className="sched-land-chip-main">
                            {isLive ? `${code} · ` : ''}
                            {s.brand_name || 'Brand'}
                          </span>
                          {rightTag && <span className="sched-land-chip-time">{rightTag}</span>}
                        </div>
                      );
                    })}
                    {overflowCount > 0 && (
                      <div style={{ fontSize: '8.5px', fontWeight: 700, color: '#475569', paddingLeft: '2px' }}>
                        +{overflowCount} more
                      </div>
                    )}
                  </div>
                );
              }

              const hasLive = cellSlots.some((s) => isLiveContentType(s.content_type));
              const hasVideo = !hasLive && cellSlots.some((s) => getFormatVariant(s.content_type) === 'video');
              const accentClass =
                !cell.isCurrentMonth || cellSlots.length === 0
                  ? ''
                  : hasLive
                    ? 'is-live-day'
                    : hasVideo
                      ? 'is-video-day'
                      : 'is-poster-day';
              const visibleSlots = cellSlots.slice(0, 3);
              const overflowCount = cellSlots.length - visibleSlots.length;
              const isMulti = visibleSlots.length > 1;

              return (
                <div
                  key={`${cell.dateKey}-${idx}`}
                  className={`sched-land-cell ${!cell.isCurrentMonth ? 'is-other' : accentClass || (isWeekend ? 'is-weekend' : '')}`}
                >
                  <div className="sched-land-cell-top">
                    <span className="sched-land-day-num">
                      {cell.day < 10 ? `0${cell.day}` : cell.day}
                    </span>
                    {hasLive && (
                      <span className="sched-land-live-tag">
                        <span className="sched-land-live-dot" />
                        <span>{t.liveTag}</span>
                      </span>
                    )}
                  </div>

                  {visibleSlots.length > 0 && (
                    <div className="sched-land-live-block">
                      {visibleSlots.map((s) => {
                        const variant = getFormatVariant(s.content_type);
                        const isLive = variant === 'live';

                        if (isLive) {
                          const { range } = formatLiveBadgeParts(s.time_window);
                          const hasNote = Boolean(showNotes && s.notes);
                          return (
                            <div
                              key={s.id}
                              className={`sched-card-live ${isMulti ? 'is-compact' : ''} ${hasNote ? 'has-note' : ''}`}
                            >
                              <div className="sched-card-live-head">
                                <div className="sched-card-live-top">
                                  <span>{t.formatLive}</span>
                                </div>
                                {range && <div className="sched-card-live-time">{range}</div>}
                              </div>
                              {hasNote && (
                                <div
                                  className={`sched-land-live-note ${isMulti ? 'is-compact' : ''}`}
                                  title={s.notes}
                                >
                                  {s.notes}
                                </div>
                              )}
                            </div>
                          );
                        }

                        const cardVariantClass = variant === 'video' ? 'is-video' : 'is-poster';
                        return (
                          <div
                            key={s.id}
                            className={`sched-card-content ${cardVariantClass} ${isMulti ? 'is-compact' : ''}`}
                          >
                            <div className="sched-card-content-head">
                              <span className="sched-card-content-label">
                                <span className={`sched-card-dot ${cardVariantClass}`} />
                                <span className={variant === 'video' ? 'sched-land-video-title' : 'sched-land-poster-title'}>
                                  {variant === 'video' ? t.formatVideo : t.formatPhoto}
                                </span>
                              </span>
                            </div>
                          </div>
                        );
                      })}
                      {overflowCount > 0 && (
                        <div style={{ fontSize: '8.5px', fontWeight: 700, color: '#475569' }}>
                          +{overflowCount} more
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="sched-doc-footer" style={{ marginTop: '6px', paddingTop: '5px' }}>
          <span>{t.preparedBy}</span>
          <div className="sched-footer-legend">
            <span className="sched-footer-legend-item">
              <span className="sched-kpi-dot" style={{ backgroundColor: '#e11d48' }} />
              <span>{t.formatLive}</span>
            </span>
            <span className="sched-footer-legend-item">
              <span className="sched-kpi-dot" style={{ backgroundColor: '#3b82f6' }} />
              <span>{t.formatPhoto}</span>
            </span>
            {counts.video > 0 && (
              <span className="sched-footer-legend-item">
                <span className="sched-kpi-dot" style={{ backgroundColor: '#9333ea' }} />
                <span>{t.formatVideo}</span>
              </span>
            )}
          </div>
          <span>
            {periodLabel} · {generatedStr}
          </span>
        </div>
      </div>,
    ];
  }

  // Layout A (Portrait Schedule Sheet: Header + Summary + Mini Calendar + Table)
  const chunks = splitPortraitRows(sortedSlots);
  const totalPages = chunks.length;

  return chunks.map((chunk) => (
    <div key={`port-${chunk.pageIndex}`} className="sched-a4-page is-portrait">
      {renderHeader(chunk.pageIndex > 0)}

      {chunk.pageIndex === 0 && (
        <>
          <div
            className="sched-summary-strip"
            style={{ gridTemplateColumns: `repeat(${counts.video > 0 ? 4 : 3}, 1fr)` }}
          >
            <div className="sched-summary-card">
              <span className="sched-summary-label">{t.summaryTotal}</span>
              <span className="sched-summary-val">{counts.total}</span>
            </div>
            <div className="sched-summary-card">
              <span className="sched-summary-label">{t.summaryPoster}</span>
              <span className="sched-summary-val" style={{ color: '#1d4ed8' }}>{counts.photo}</span>
            </div>
            <div className="sched-summary-card">
              <span className="sched-summary-label">{t.summaryLive}</span>
              <span className="sched-summary-val" style={{ color: '#b91c1c' }}>{counts.live}</span>
            </div>
            {counts.video > 0 && (
              <div className="sched-summary-card">
                <span className="sched-summary-label">{t.summaryVideo}</span>
                <span className="sched-summary-val" style={{ color: '#7e22ce' }}>{counts.video}</span>
              </div>
            )}
          </div>

          <h4 className="sched-section-heading">{t.calendarOverview}</h4>
          <div className="sched-mini-cal-wrap">
            <div className="sched-mini-cal-head">
              {weekdays.map((wd) => (
                <div key={wd}>{wd.toUpperCase()}</div>
              ))}
            </div>
            <div className="sched-mini-cal-grid">
              {monthCells.map((cell, idx) => {
                const dayList = cell.isCurrentMonth ? slotsByDate.get(cell.dateKey) || [] : [];
                return (
                  <div
                    key={`${cell.dateKey}-${idx}`}
                    className={`sched-mini-cal-cell ${!cell.isCurrentMonth ? 'is-other' : ''} ${dayList.length > 0 ? 'has-items' : ''}`}
                  >
                    <span className="sched-mini-cal-day">
                      {cell.day < 10 ? `0${cell.day}` : cell.day}
                    </span>
                    {dayList.length > 0 && (
                      <div className="sched-mini-cal-dots">
                        {dayList.slice(0, 3).map((s) => {
                          const v = getFormatVariant(s.content_type);
                          const badgeText =
                            v === 'live'
                              ? s.time_window
                                ? s.time_window.split(':')[0]
                                : 'LIVE'
                              : v === 'video'
                                ? 'VID'
                                : 'POST';
                          return (
                            <span key={s.id} className={`sched-mini-badge is-${v}`}>
                              {badgeText}
                            </span>
                          );
                        })}
                        {dayList.length > 3 && (
                          <span className="sched-mini-badge is-photo">+{dayList.length - 3}</span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      <h4 className="sched-section-heading">{t.scheduleDetails}</h4>
      {sortedSlots.length === 0 ? (
        <div style={{ padding: '24px', textAlign: 'center', color: '#64748b', fontSize: '13px', border: '1px dashed #cbd5e1', borderRadius: '8px' }}>
          {t.noItems}
        </div>
      ) : (
        <table className="sched-table">
          <colgroup>
            <col style={{ width: '7%' }} />
            <col style={{ width: '21%' }} />
            <col style={{ width: '21%' }} />
            <col style={{ width: '17%' }} />
            {showNotes && <col style={{ width: showStatus ? '21%' : '34%' }} />}
            {showStatus && <col style={{ width: showNotes ? '13%' : '34%' }} />}
          </colgroup>
          <thead>
            <tr>
              <th>{t.colNo}</th>
              <th>{t.colDate}</th>
              <th>{t.colFormat}</th>
              <th>{t.colTime}</th>
              {showNotes && <th>{t.colTopic}</th>}
              {showStatus && <th>{t.colStatus}</th>}
            </tr>
          </thead>
          <tbody>
            {chunk.rows.map((slot, rowIdx) => {
              const globalNo = (chunk.pageIndex === 0 ? 0 : 10 + (chunk.pageIndex - 1) * 22) + rowIdx + 1;
              const variant = getFormatVariant(slot.content_type);
              const isLive = isLiveContentType(slot.content_type);
              const statusInfo = getSlotDisplayStatus(slot, t);

              return (
                <tr key={slot.id || globalNo}>
                  <td style={{ fontWeight: 700, color: '#64748b' }}>{globalNo}</td>
                  <td style={{ fontWeight: 600 }}>{formatRowDate(slot.planned_date_str, lang)}</td>
                  <td>
                    <span className={`sched-fmt-pill is-${variant}`}>
                      {formatLabel(slot.content_type)}
                    </span>
                  </td>
                  <td style={{ fontWeight: isLive ? 700 : 500, color: isLive ? '#0f172a' : '#94a3b8' }}>
                    {isLive ? slot.time_window || t.noTime : t.noTime}
                  </td>
                  {showNotes && (
                    <td style={{ color: slot.notes ? '#334155' : '#94a3b8' }}>
                      {slot.notes || '—'}
                    </td>
                  )}
                  {showStatus && (
                    <td>
                      <span className={`sched-status-pill is-${statusInfo.variant}`}>
                        {statusInfo.label}
                      </span>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <div className="sched-doc-footer">
        <span>{t.preparedBy}</span>
        <span>
          {generatedStr} · {t.pageOf(chunk.pageIndex + 1, totalPages)}
        </span>
      </div>
    </div>
  ));
};

export const ScheduleExportModal = ({
  isOpen,
  onClose,
  monthNumber,
  yearNumber,
  selectedBrandId = 'all',
  brands = [],
  brandLogoMap = new Map(),
  slots = [],
}) => {
  const toast = useToast();
  const previewPaneRef = useRef(null);
  const offscreenMasterRef = useRef(null);
  const batchOffscreenRefs = useRef(new Map());

  const [exportMode, setExportMode] = useState('batch'); // 'batch' | 'master'
  const [layoutMode, setLayoutMode] = useState('calendar'); // 'calendar' | 'sheet'
  const [lang, setLang] = useState('en'); // 'en' | 'kh'
  const [showStatus, setShowStatus] = useState(false);
  const [showNotes, setShowNotes] = useState(true);
  const [activeBrandId, setActiveBrandId] = useState('');
  const [selectedBatchBrandIds, setSelectedBatchBrandIds] = useState([]);
  const [exportingFormat, setExportingFormat] = useState(null); // 'pdf' | 'img' | null
  const [exportProgress, setExportProgress] = useState('');
  const isExporting = exportingFormat !== null;

  const clientGroups = useMemo(() => {
    const map = new Map();
    (slots || []).forEach((s) => {
      const bId = String(s.brand_id || '');
      if (!bId) return;
      if (!map.has(bId)) {
        const brandObj = (brands || []).find((b) => String(b.brand_id || b.id) === bId);
        const name = s.brand_name || brandObj?.brand_name || brandObj?.name || `Brand #${bId}`;
        const logoUrl =
          brandLogoMap.get(bId) ||
          brandLogoMap.get(name.toLowerCase().trim()) ||
          brandObj?.image_url ||
          brandObj?.logo_url ||
          null;
        map.set(bId, { brandId: bId, name, logoUrl, slots: [] });
      }
      map.get(bId).slots.push(s);
    });

    return Array.from(map.values())
      .map((g) => ({
        ...g,
        slots: sortSlotsChronological(g.slots),
        liveCount: g.slots.filter((x) => getFormatVariant(x.content_type) === 'live').length,
        photoCount: g.slots.filter((x) => getFormatVariant(x.content_type) === 'photo').length,
        videoCount: g.slots.filter((x) => getFormatVariant(x.content_type) === 'video').length,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [slots, brands, brandLogoMap]);

  useEffect(() => {
    if (!isOpen) return;
    setExportMode('batch');
    if (selectedBrandId && selectedBrandId !== 'all') {
      const targetId = String(selectedBrandId);
      setActiveBrandId(targetId);
      const existsInGroups = clientGroups.some((g) => g.brandId === targetId);
      setSelectedBatchBrandIds(
        existsInGroups ? [targetId] : clientGroups.map((g) => g.brandId)
      );
    } else {
      if (clientGroups.length > 0) {
        setActiveBrandId(clientGroups[0].brandId);
      }
      setSelectedBatchBrandIds(clientGroups.map((g) => g.brandId));
    }
    setLayoutMode('calendar');
    setExportProgress('');
  }, [isOpen, selectedBrandId, clientGroups]);

  const effectiveLayout = exportMode === 'master' ? 'calendar' : layoutMode;
  const isLandscape = effectiveLayout === 'calendar' || exportMode === 'master';
  const basePreviewWidth = isLandscape ? 1122 : 794;
  const previewScale = usePreviewScale(isOpen, previewPaneRef, basePreviewWidth);

  const activeClientGroup = useMemo(() => {
    return clientGroups.find((g) => g.brandId === String(activeBrandId)) || clientGroups[0] || null;
  }, [clientGroups, activeBrandId]);

  const previewClientInfo = exportMode === 'master' ? null : activeClientGroup;
  const previewSlots =
    exportMode === 'master' ? slots : activeClientGroup ? activeClientGroup.slots : [];

  const monthShort = ENGLISH_SHORT_MONTHS[monthNumber - 1] || 'Month';
  const orientation = isLandscape ? 'l' : 'p';

  const getBaseFileNameForBrand = (brandName) =>
    `${sanitizePdfFilename(brandName, 'Client')}_${monthShort}_${yearNumber}_Schedule`;

  const exportContainerAs = async (container, baseName, format) => {
    const elements = container.querySelectorAll('.sched-a4-page');
    if (format === 'img') {
      await exportElementsToImages({ elements, filename: baseName });
      return `${baseName}.png`;
    }
    const pdfName = `${baseName}.pdf`;
    await exportElementsToPdf({ elements, filename: pdfName, orientation });
    return pdfName;
  };

  const handleDownloadMaster = async (format = 'pdf') => {
    if (!offscreenMasterRef.current || isExporting) return;
    setExportingFormat(format);
    try {
      const baseName = `Master_Schedule_${monthShort}_${yearNumber}`;
      const exportedName = await exportContainerAs(offscreenMasterRef.current, baseName, format);
      if (toast?.success) toast.success(`Downloaded ${exportedName}`);
    } catch (err) {
      console.error('Schedule export failed:', err);
      if (toast?.error) toast.error('Failed to export schedule');
    } finally {
      setExportingFormat(null);
    }
  };

  const handleDownloadOneBatchBrand = async (group, format = 'pdf') => {
    if (isExporting) return;
    const container = batchOffscreenRefs.current.get(group.brandId);
    if (!container) return;

    setExportingFormat(format);
    setExportProgress(`Exporting ${group.name}...`);
    try {
      const baseName = getBaseFileNameForBrand(group.name);
      const exportedName = await exportContainerAs(container, baseName, format);
      if (toast?.success) toast.success(`Downloaded ${exportedName}`);
    } catch (err) {
      console.error(`Export failed for ${group.name}:`, err);
      if (toast?.error) toast.error(`Failed to export ${group.name}`);
    } finally {
      setExportingFormat(null);
      setExportProgress('');
    }
  };

  const handleDownloadBatch = async (format = 'pdf') => {
    const targets = clientGroups.filter((g) => selectedBatchBrandIds.includes(g.brandId));
    if (targets.length === 0 || isExporting) return;

    setExportingFormat(format);
    let successCount = 0;
    const label = format === 'img' ? 'PNG' : 'PDF';

    try {
      for (let i = 0; i < targets.length; i++) {
        const group = targets[i];
        setExportProgress(`Generating ${label} ${i + 1} / ${targets.length}: ${group.name}...`);
        const container = batchOffscreenRefs.current.get(group.brandId);
        if (!container) continue;
        await exportContainerAs(container, getBaseFileNameForBrand(group.name), format);
        successCount += 1;
        if (i < targets.length - 1) {
          await new Promise((r) => setTimeout(r, 260));
        }
      }

      if (toast?.success) {
        toast.success(`Exported ${successCount} client ${label} file${successCount === 1 ? '' : 's'}`);
      }
    } catch (err) {
      console.error(`Batch ${label} export error:`, err);
      if (toast?.error) toast.error(`Some ${label} files failed to export`);
    } finally {
      setExportingFormat(null);
      setExportProgress('');
    }
  };

  const toggleBatchBrand = (bId) => {
    setSelectedBatchBrandIds((prev) =>
      prev.includes(bId) ? prev.filter((id) => id !== bId) : [...prev, bId]
    );
  };

  const allBatchChecked =
    clientGroups.length > 0 && selectedBatchBrandIds.length === clientGroups.length;

  const toggleSelectAllBatch = () => {
    if (allBatchChecked) {
      setSelectedBatchBrandIds([]);
    } else {
      setSelectedBatchBrandIds(clientGroups.map((g) => g.brandId));
    }
  };

  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !isExporting && onClose()}
      size="xl"
      contentClassName="sched-export-modal-content"
    >
      <div className="sched-export-shell">
        {/* Header */}
        <div className="sched-export-topbar">
          <div className="sched-export-title-wrap">
            <h2>
              <CalendarIcon size={19} color="#2563eb" />
              <span>Export Client Schedule</span>
            </h2>
            <p>
              {ENGLISH_MONTHS[monthNumber - 1]} {yearNumber} · Live-first order (LM → LA1 → LA2)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            style={{
              background: 'none',
              border: 'none',
              color: '#64748b',
              cursor: 'pointer',
              padding: '6px',
              borderRadius: '6px',
            }}
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        {/* Controls Toolbar */}
        <div className="sched-export-controls">
          {/* Mode Switcher */}
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <div className="sched-export-seg-group">
              <button
                type="button"
                className={`sched-export-seg-btn ${exportMode === 'batch' ? 'is-active' : ''}`}
                onClick={() => setExportMode('batch')}
              >
                <Users size={13} />
                <span>All Clients</span>
              </button>
              <button
                type="button"
                className={`sched-export-seg-btn ${exportMode === 'master' ? 'is-active' : ''}`}
                onClick={() => setExportMode('master')}
              >
                <Layers size={13} />
                <span>Master Calendar</span>
              </button>
            </div>

              {exportMode !== 'master' && (
                <div className="sched-export-seg-group">
                  <button
                    type="button"
                    className={`sched-export-seg-btn ${layoutMode === 'calendar' ? 'is-active' : ''}`}
                    onClick={() => setLayoutMode('calendar')}
                    title="A4 Landscape: Full Monthly Grid"
                  >
                    <CalendarIcon size={13} />
                    <span>Calendar Grid</span>
                  </button>
                  <button
                    type="button"
                    className={`sched-export-seg-btn ${layoutMode === 'sheet' ? 'is-active' : ''}`}
                    onClick={() => setLayoutMode('sheet')}
                    title="A4 Portrait: Mini Calendar + Detailed Table"
                  >
                    <FileText size={13} />
                    <span>Schedule Sheet</span>
                  </button>
                </div>
              )}
            </div>

            {/* Clean Display Toggles */}
            <div className="sched-export-toggles">
              <div className="sched-export-seg-group">
                <button
                  type="button"
                  className={`sched-export-seg-btn ${lang === 'en' ? 'is-active' : ''}`}
                  onClick={() => setLang('en')}
                >
                  <Globe size={12} />
                  <span>EN</span>
                </button>
                <button
                  type="button"
                  className={`sched-export-seg-btn ${lang === 'kh' ? 'is-active' : ''}`}
                  onClick={() => setLang('kh')}
                >
                  <span>ខ្មែរ</span>
                </button>
              </div>

              {exportMode !== 'master' && (
                <button
                  type="button"
                  className={`sched-export-check-pill ${showNotes ? 'is-checked' : ''}`}
                  onClick={() => setShowNotes((v) => !v)}
                >
                  {showNotes ? <CheckSquare size={14} /> : <Square size={14} />}
                  <span>{effectiveLayout === 'calendar' ? 'Live Note' : 'Topic / Note'}</span>
                </button>
              )}

              {effectiveLayout === 'sheet' && (
                <button
                  type="button"
                  className={`sched-export-check-pill ${showStatus ? 'is-checked' : ''}`}
                  onClick={() => setShowStatus((v) => !v)}
                >
                  {showStatus ? <CheckSquare size={14} /> : <Square size={14} />}
                  <span>Show Status</span>
                </button>
              )}
            </div>
          </div>

          {/* Preview + Optional Batch Sidebar */}
          <div className="sched-export-body">
            {exportMode === 'batch' && (
              <div className="sched-export-sidebar">
                <div className="sched-export-sidebar-head">
                  <button
                    type="button"
                    onClick={toggleSelectAllBatch}
                    style={{
                      background: 'none',
                      border: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontSize: '12px',
                      fontWeight: 700,
                      color: '#0f172a',
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  >
                    {allBatchChecked ? <CheckSquare size={15} color="#2563eb" /> : <Square size={15} color="#64748b" />}
                    <span>Select All ({clientGroups.length})</span>
                  </button>
                  <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 600 }}>
                    {selectedBatchBrandIds.length} chosen
                  </span>
                </div>

                <div className="sched-export-sidebar-list">
                  {clientGroups.length === 0 ? (
                    <div style={{ padding: '20px', textAlign: 'center', fontSize: '12.5px', color: '#64748b' }}>
                      No client deliverables scheduled for this month.
                    </div>
                  ) : (
                    clientGroups.map((group) => {
                      const isChecked = selectedBatchBrandIds.includes(group.brandId);
                      const isPreviewing = activeClientGroup?.brandId === group.brandId;

                      return (
                        <div
                          key={group.brandId}
                          className={`sched-batch-row ${isPreviewing ? 'is-previewing' : ''}`}
                          onClick={() => setActiveBrandId(group.brandId)}
                        >
                          <div className="sched-batch-row-left">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleBatchBrand(group.brandId);
                              }}
                              style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', display: 'inline-flex' }}
                              title="Include in batch export"
                            >
                              {isChecked ? (
                                <CheckSquare size={16} color="#2563eb" />
                              ) : (
                                <Square size={16} color="#94a3b8" />
                              )}
                            </button>
                            {group.logoUrl && (
                              <img
                                src={resolveMediaUrl(group.logoUrl)}
                                alt={group.name}
                                className="sched-batch-row-logo"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                              />
                            )}
                            <div className="sched-batch-row-info">
                              <div className="sched-batch-row-name">{group.name}</div>
                              <div className="sched-batch-row-meta">
                                {group.liveCount} Live · {group.photoCount} Poster
                                {group.videoCount > 0 ? ` · ${group.videoCount} Video` : ''}
                              </div>
                            </div>
                          </div>

                          <div className="sched-batch-actions">
                            <button
                              type="button"
                              className="sched-batch-dl-btn"
                              disabled={isExporting}
                              title={`Download ${getBaseFileNameForBrand(group.name)}.png`}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDownloadOneBatchBrand(group, 'img');
                              }}
                            >
                              <ImageIcon size={11} />
                              <span>IMG</span>
                            </button>
                            <button
                              type="button"
                              className="sched-batch-dl-btn"
                              disabled={isExporting}
                              title={`Download ${getBaseFileNameForBrand(group.name)}.pdf`}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDownloadOneBatchBrand(group, 'pdf');
                              }}
                            >
                              <Download size={11} />
                              <span>PDF</span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* Live Scaled WYSIWYG Preview */}
            <div className="sched-export-preview-pane" ref={previewPaneRef}>
              {clientGroups.length === 0 && exportMode !== 'master' ? (
                <div style={{ margin: 'auto', padding: '40px', textAlign: 'center', background: '#ffffff', borderRadius: '10px', border: '1px solid #cbd5e1', maxWidth: '420px' }}>
                  <p style={{ margin: '0 0 6px', fontWeight: 700, fontSize: '15px', color: '#0f172a' }}>
                    No schedules found for {ENGLISH_MONTHS[monthNumber - 1]} {yearNumber}
                  </p>
                  <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
                    Use Plan Brand Blueprint first to add deliverables for this month.
                  </p>
                </div>
              ) : (
                buildSchedulePages({
                  brandInfo: previewClientInfo,
                  slots: previewSlots,
                  monthNumber,
                  yearNumber,
                  layoutMode: effectiveLayout,
                  isMasterMode: exportMode === 'master',
                  lang,
                  showStatus,
                  showNotes,
                }).map((pageEl, idx) => (
                  <ScaledPreviewPage
                    key={`prev-${idx}-${activeClientGroup?.brandId || 'master'}-${effectiveLayout}`}
                    scale={previewScale}
                    baseWidth={basePreviewWidth}
                    aspectRatio={isLandscape ? 0.707 : 1.414}
                  >
                    {pageEl}
                  </ScaledPreviewPage>
                ))
              )}
            </div>
          </div>

          {/* Footer Actions */}
          <div className="sched-export-footer">
            {exportProgress ? (
              <div className="sched-export-progress">{exportProgress}</div>
            ) : exportMode === 'batch' ? (
              <div style={{ fontSize: '12px', color: '#64748b' }}>
                {selectedBatchBrandIds.length} client{selectedBatchBrandIds.length === 1 ? '' : 's'} selected · Exports 1 file per client
              </div>
            ) : (
              <div style={{ fontSize: '12px', color: '#64748b' }}>
                Ready as A4 {isLandscape ? 'Landscape' : 'Portrait'} · {lang === 'kh' ? 'ខ្មែរ' : 'English'}
              </div>
            )}

            <div className="sched-export-footer-actions">
              <Button variant="outline" size="sm" onClick={onClose} disabled={isExporting}>
                Close
              </Button>
              {exportMode === 'batch' ? (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    startIcon={<ImageIcon size={14} />}
                    loading={exportingFormat === 'img'}
                    disabled={isExporting || selectedBatchBrandIds.length === 0}
                    onClick={() => handleDownloadBatch('img')}
                  >
                    Download Images ({selectedBatchBrandIds.length})
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    startIcon={<Download size={14} />}
                    loading={exportingFormat === 'pdf'}
                    disabled={isExporting || selectedBatchBrandIds.length === 0}
                    onClick={() => handleDownloadBatch('pdf')}
                  >
                    Download PDFs ({selectedBatchBrandIds.length})
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    startIcon={<ImageIcon size={14} />}
                    loading={exportingFormat === 'img'}
                    disabled={isExporting || slots.length === 0}
                    onClick={() => handleDownloadMaster('img')}
                  >
                    Download Image
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    startIcon={<Download size={14} />}
                    loading={exportingFormat === 'pdf'}
                    disabled={isExporting || slots.length === 0}
                    onClick={() => handleDownloadMaster('pdf')}
                  >
                    Download PDF
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Offscreen full-res render targets for crisp html2canvas PNG & PDF exports */}
        <div
          style={{
            position: 'fixed',
            left: '-12000px',
            top: 0,
            pointerEvents: 'none',
            zIndex: -9999,
          }}
        >
          {exportMode === 'master' && (
            <div ref={offscreenMasterRef}>
              {buildSchedulePages({
                brandInfo: null,
                slots,
                monthNumber,
                yearNumber,
                layoutMode: effectiveLayout,
                isMasterMode: true,
                lang,
                showStatus,
                showNotes,
              })}
            </div>
          )}

          {exportMode === 'batch' &&
            clientGroups.map((group) => (
              <div
                key={`offscreen-${group.brandId}`}
                ref={(el) => {
                  if (el) batchOffscreenRefs.current.set(group.brandId, el);
                  else batchOffscreenRefs.current.delete(group.brandId);
                }}
              >
                {buildSchedulePages({
                  brandInfo: group,
                  slots: group.slots,
                  monthNumber,
                  yearNumber,
                  layoutMode: effectiveLayout,
                  isMasterMode: false,
                  lang,
                  showStatus,
                  showNotes,
                })}
              </div>
            ))}
        </div>
      </Modal>
  );
};
