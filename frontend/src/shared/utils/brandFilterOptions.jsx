import React from 'react';
import { Globe, Layers, Image, Video, Radio } from 'lucide-react';

const facebookIcon = (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="#1877f2">
    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
  </svg>
);

const tiktokIcon = (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298-.002.595.042.88.13V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 3 15.66a6.34 6.34 0 0 0 10.82 4.46v-7.05a8.28 8.28 0 0 0 5.77 2.29V11.9a4.84 4.84 0 0 1-3-1.07 4.82 4.82 0 0 1-1.39-2.14h4.39v-2z" />
  </svg>
);

export const PLATFORM_FILTER_OPTIONS = [
  { value: 'all', label: 'All Platforms', icon: <Globe size={14} /> },
  { value: 'facebook', label: 'Facebook', icon: facebookIcon },
  { value: 'tiktok', label: 'TikTok', icon: tiktokIcon },
];

export const FORMAT_FILTER_OPTIONS = [
  { value: 'all', label: 'All Formats', icon: <Layers size={14} /> },
  { value: 'photo', label: 'Photo', icon: <Image size={14} /> },
  { value: 'video', label: 'Video', icon: <Video size={14} /> },
  { value: 'live', label: 'Live Stream', icon: <Radio size={14} /> },
];

export const matchesPlatformFilter = (post, platformFilter) => {
  if (!platformFilter || platformFilter === 'all') return true;
  return (post?.platform || 'facebook').toLowerCase() === platformFilter.toLowerCase();
};

export const matchesFormatFilter = (post, formatFilter) => {
  if (!formatFilter || formatFilter === 'all') return true;
  const m = (post?.media_type || 'photo').toLowerCase();
  const isLive = m === 'live' || m.includes('live');
  const isVideo = (m === 'video' || m === 'reel') && !isLive;
  if (formatFilter === 'live') return isLive;
  if (formatFilter === 'video') return isVideo;
  if (formatFilter === 'photo') return !isLive && !isVideo;
  return m === formatFilter.toLowerCase();
};

export const matchesSlotFormat = (slot, formatFilter) => {
  if (!formatFilter || formatFilter === 'all') return true;
  const ct = (slot?.content_type || '').toLowerCase();
  if (formatFilter === 'photo') return ct === 'poster' || ct === 'photo';
  if (formatFilter === 'video') return ct === 'video' || ct === 'reel';
  if (formatFilter === 'live') return ct === 'live';
  return true;
};

export const buildPageFilterOptions = (pages = []) => [
  { value: 'all', label: 'All Pages' },
  ...pages.map((p) => ({
    value: String(p.id),
    label: p.name || p.page_name,
    icon: (p.platform || 'facebook').toLowerCase() === 'tiktok' ? tiktokIcon : facebookIcon,
  })),
];

export const buildBrandFilterSearchParams = ({
  timeFilter = 'this_month',
  customRange = { start: '', end: '' },
  platformFilter = 'all',
  pageFilter = 'all',
  formatFilter = 'all',
  extraParams = {},
} = {}) => {
  const params = new URLSearchParams();
  if (timeFilter && timeFilter !== 'this_month') {
    params.set('range', timeFilter);
    if (timeFilter === 'custom') {
      if (customRange?.start) params.set('start', customRange.start);
      if (customRange?.end) params.set('end', customRange.end);
    }
  }
  if (platformFilter && platformFilter !== 'all') params.set('platform', platformFilter);
  if (pageFilter && pageFilter !== 'all') params.set('page_id', pageFilter);
  if (formatFilter && formatFilter !== 'all') params.set('format', formatFilter);
  Object.entries(extraParams).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      params.set(k, String(v));
    }
  });
  return params;
};

const formatYmdShort = (ymd, withYear = true) => {
  if (!ymd) return '';
  const d = new Date(`${ymd}T00:00:00`);
  if (isNaN(d.getTime())) return ymd;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(withYear ? { year: 'numeric' } : {}),
  });
};

export const formatFilterPeriodLabel = (timeFilter, resolvedRange) => {
  const { startDate, endDate, isAllTime, modalMonth, modalYear } = resolvedRange || {};
  if (isAllTime || timeFilter === 'all') {
    return { shortLabel: 'All Months', fullLabel: 'All Time • All Months' };
  }
  if (timeFilter === 'this_month' || timeFilter === 'last_month') {
    const d = new Date((modalYear || new Date().getFullYear()), (modalMonth || 1) - 1, 1);
    const monthLabel = d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    return { shortLabel: monthLabel, fullLabel: `Monthly Contract • ${monthLabel}` };
  }
  if (startDate && endDate) {
    if (startDate === endDate) {
      const dayLabel = formatYmdShort(startDate, true);
      if (timeFilter === 'today') return { shortLabel: `Today (${formatYmdShort(startDate, false)})`, fullLabel: `Today • ${dayLabel}` };
      if (timeFilter === 'yesterday') return { shortLabel: `Yesterday (${formatYmdShort(startDate, false)})`, fullLabel: `Yesterday • ${dayLabel}` };
      return { shortLabel: dayLabel, fullLabel: `Selected Date • ${dayLabel}` };
    }
    const sameYear = startDate.slice(0, 4) === endDate.slice(0, 4);
    const rangeText = `${formatYmdShort(startDate, !sameYear)} – ${formatYmdShort(endDate, true)}`;
    if (timeFilter === 'this_week') {
      return { shortLabel: rangeText, fullLabel: `This Week • ${rangeText}` };
    }
    return { shortLabel: rangeText, fullLabel: `Custom Range • ${rangeText}` };
  }
  return { shortLabel: 'All Months', fullLabel: 'All Time • All Months' };
};
