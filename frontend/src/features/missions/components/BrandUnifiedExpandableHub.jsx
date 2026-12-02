import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Target,
  CheckCircle2,
  Clock,
  Calendar,
  Plus,
  ChevronRight,
  Eye,
  TrendingUp,
  Maximize2,
  Minimize2,
  Edit3,
  Layers,
  RotateCcw,
} from 'lucide-react';
import { Input, Select, Button, Skeleton, TablePagination, DateRangeFilter } from '../../../shared/components/ui';
import { isPostInDateRange, resolveFilterDateRange } from '../../../shared/components/ui/DateRangeFilter';
import { useUrlFilters } from '../../../shared/hooks/useUrlFilters';
import {
  buildBrandFilterSearchParams,
  formatFilterPeriodLabel,
} from '../../../shared/utils/brandFilterOptions';
import { BrandUnifiedTableSkeleton } from '../../../shared/components/skeletons';
import * as missionApi from '../api/missionApi';
import { useBrands, useMonthAudit, useCalendarSlots, useBrandStats } from '../../../shared/hooks/queries';
import { SetMissionModal } from './SetMissionModal';
import { SlotDatePopover } from './SlotDatePopover';
import { AddSlotModal } from './AddSlotModal';
import { invalidateMissionCaches } from '../../../shared/utils/cacheSync';

// Legacy helper for backwards compatibility (no-op since TanStack Query manages cache)
export const clearHubCache = () => {};

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const BrandUnifiedExpandableHub = () => {
  const navigate = useNavigate();
  const location = useLocation();

  // URL-synced filters (Date range, status, sort, search)
  const { filters, setFilter, setFilters, resetFilters } = useUrlFilters({
    range: 'this_month',
    start: '',
    end: '',
    status: 'active_brands',
    sort: 'brand_name',
    search: '',
  }, {
    debouncedKeys: ['search'],
    debounceDelay: 300,
    pageKey: null,
  });

  const {
    range: timeFilter,
    start: customStart,
    end: customEnd,
    status: statusFilter,
    sort: sortBy,
    search: searchTerm,
  } = filters;

  const customRange = useMemo(() => ({
    start: customStart,
    end: customEnd,
  }), [customStart, customEnd]);

  // Normalize active date filter into canonical [startDate, endDate] bounds (or all-time)
  const resolvedDateRange = useMemo(
    () => resolveFilterDateRange(timeFilter, customStart, customEnd),
    [timeFilter, customStart, customEnd]
  );
  const { modalMonth: month, modalYear: year } = resolvedDateRange;
  const monthNames = MONTH_NAMES;

  const missionFilterParams = useMemo(() => {
    if (resolvedDateRange.isAllTime || timeFilter === 'all') {
      return { range: 'all' };
    }
    return {
      startDate: resolvedDateRange.startDate,
      endDate: resolvedDateRange.endDate,
    };
  }, [resolvedDateRange.isAllTime, resolvedDateRange.startDate, resolvedDateRange.endDate, timeFilter]);

  const planPeriod = useMemo(
    () => formatFilterPeriodLabel(timeFilter, resolvedDateRange),
    [timeFilter, resolvedDateRange]
  );

  // TanStack Query: Master Brands, Audit, Slots, and Brand Stats for [startDate, endDate] or all time
  const { data: allMasterBrands = [] } = useBrands();
  const { data: rawAudit = [], isLoading: auditLoading } = useMonthAudit(missionFilterParams);
  const { data: rawSlots = [], isLoading: slotsLoading } = useCalendarSlots('all', missionFilterParams);

  const statsParams = useMemo(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Phnom_Penh';
    return {
      range: timeFilter,
      startDate: timeFilter === 'custom' ? (resolvedDateRange.startDate || undefined) : (customRange.start || undefined),
      endDate: timeFilter === 'custom' ? (resolvedDateRange.endDate || undefined) : (customRange.end || undefined),
      timezone: tz,
    };
  }, [timeFilter, customRange.start, customRange.end, resolvedDateRange.startDate, resolvedDateRange.endDate]);
  const { data: statsList = [], isLoading: statsLoading } = useBrandStats(statsParams);

  const loading = auditLoading || slotsLoading || statsLoading;

  // Local state for optimistic mutation overrides
  const [auditList, setAuditList] = useState([]);
  const [allSlots, setAllSlots] = useState([]);

  useEffect(() => {
    setAuditList(rawAudit);
  }, [rawAudit]);

  useEffect(() => {
    setAllSlots(rawSlots);
  }, [rawSlots]);

  // Expanded Rows State (Set of brand_ids)
  const [expandedBrandIds, setExpandedBrandIds] = useState(() => new Set());

  // Multi-select for Combined View
  const [selectedBrandIds, setSelectedBrandIds] = useState([]);

  // Modals & Popovers
  const [activeBlueprintModal, setActiveBlueprintModal] = useState({ isOpen: false, brandId: null });
  const [activeSlotPopover, setActiveSlotPopover] = useState({ isOpen: false, slot: null, brandName: '' });
  const [activeAddSlotModal, setActiveAddSlotModal] = useState({ isOpen: false, brandId: null, brandName: '', initialDate: '' });

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('moonpulse_table_page_size');
        const parsed = parseInt(saved, 10);
        if ([10, 25, 50, 100].includes(parsed)) return parsed;
      } catch (err) {
        console.warn('Failed to read table page size preference:', err);
      }
    }
    return 25;
  });

  const handlePageSizeChange = (newSize) => {
    setItemsPerPage(newSize);
    setCurrentPage(1);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('moonpulse_table_page_size', String(newSize));
      } catch (err) {
        console.warn('Failed to persist page size preference:', err);
      }
    }
  };

  const handleTimeFilterChange = (newVal) => {
    if (newVal === 'custom') {
      setFilter('range', 'custom');
    } else {
      setFilters({ range: newVal, start: '', end: '' });
    }
    setCurrentPage(1);
  };

  const handleCustomRangeChange = (range) => {
    const hasBounds = Boolean(range?.start || range?.end);
    setFilters({
      ...(hasBounds ? { range: 'custom' } : {}),
      start: range?.start || '',
      end: range?.end || '',
    });
    setCurrentPage(1);
  };

  const hasActiveFilters =
    timeFilter !== 'this_month' ||
    customStart !== '' ||
    customEnd !== '' ||
    statusFilter !== 'active_brands' ||
    sortBy !== 'brand_name' ||
    Boolean(searchTerm.trim());

  const handleResetFilters = () => {
    resetFilters();
    setCurrentPage(1);
  };

  // Merge Brands, Missions, and Performance Analytics
  const mergedBrands = useMemo(() => {
    const auditMap = new Map();
    auditList.forEach((a) => {
      auditMap.set(String(a.brand_id), a);
    });

    const statsMap = new Map();
    statsList.forEach((s) => {
      statsMap.set(String(s.brand_id || s.id), s);
    });

    const slotsMap = new Map();
    allSlots.forEach((slot) => {
      const bId = String(slot.brand_id);
      if (!slotsMap.has(bId)) slotsMap.set(bId, []);
      slotsMap.get(bId).push(slot);
    });

    const list = allMasterBrands.map((b) => {
      const bId = String(b.brand_id || b.id);
      const audit = auditMap.get(bId);
      const stats = statsMap.get(bId);
      const slots = slotsMap.get(bId) || [];

      const rawPosts = stats?.posts || [];
      const matchingPosts = rawPosts.filter((p) =>
        isPostInDateRange(p, timeFilter, customRange.start, customRange.end)
      );

      const postsCount = matchingPosts.length;
      const viewsCount = matchingPosts.reduce((sum, p) => sum + (Number(p.views_count) || 0), 0);
      const reachCount = matchingPosts.reduce((sum, p) => sum + (Number(p.reach_count) || 0), 0);
      const engagementCount = matchingPosts.reduce((sum, p) => sum + (Number(p.engagement) || 0), 0);

      const imageUrl = b.image_url || b.logo_url || b.logo || (stats && (stats.image_url || stats.logo_url));

      if (audit) {
        // Option 3 (Split Tracks): Schedulable Posts (Posters + Videos) & Lives evaluated distinctly
        const schedulableSlots = slots.filter((s) => s.content_type !== 'live');
        const liveSlots = slots.filter((s) => s.content_type === 'live');

        const postsTarget = schedulableSlots.length;
        const postsCompleted = schedulableSlots.filter((s) => s.computed_status === 'completed' || s.computed_status === 'compensated').length;
        const postsScheduled = schedulableSlots.filter((s) => s.computed_status === 'scheduled').length;
        const postsCovered = postsCompleted + postsScheduled;
        const postsRemaining = Math.max(0, postsTarget - postsCovered);
        const postsPercent = postsTarget > 0 ? Math.round((postsCovered / postsTarget) * 100) : 0;
        const postsPubPercent = postsTarget > 0 ? Math.round((postsCompleted / postsTarget) * 100) : 0;
        const postsSchedPercent = postsTarget > 0 ? Math.round((postsScheduled / postsTarget) * 100) : 0;
        const isPostsMet = postsTarget > 0 && postsCovered >= postsTarget;

        const livesTarget = liveSlots.length;
        const livesCompleted = liveSlots.filter((s) => s.computed_status === 'completed' || s.computed_status === 'compensated').length;
        const livesScheduled = liveSlots.filter((s) => s.computed_status === 'scheduled').length;
        const livesCovered = livesCompleted + livesScheduled;
        const livesRemaining = Math.max(0, livesTarget - livesCovered);
        const livesPercent = livesTarget > 0 ? Math.round((livesCovered / livesTarget) * 100) : 0;
        const isLivesMet = livesTarget > 0 && livesCovered >= livesTarget;

        const isBrandFullyScheduled =
          postsTarget > 0 && livesTarget > 0
            ? isPostsMet && isLivesMet
            : postsTarget > 0
            ? isPostsMet
            : livesTarget > 0
            ? isLivesMet
            : false;

        const effectiveCoveredSlots = postsTarget > 0 ? postsCovered : livesCovered;
        const effectiveScheduledSlots = postsTarget > 0 ? postsScheduled : livesScheduled;
        const effectiveRemainingSlots = postsTarget > 0 ? postsRemaining : livesRemaining;
        const effectiveCoverageRate = postsTarget > 0 ? postsPercent : livesPercent;

        return {
          ...audit,
          total_slots: audit.total_slots || slots.length,
          completed_slots: audit.completed_slots || 0,
          brand_id: bId,
          brand_name: audit.brand_name || b.brand_name || b.name,
          image_url: imageUrl || audit.image_url,
          has_blueprint: true,
          slots,
          // Split metrics for Option 3
          posts_target: postsTarget,
          posts_completed: postsCompleted,
          posts_scheduled: postsScheduled,
          posts_covered: postsCovered,
          posts_remaining: postsRemaining,
          posts_percent: postsPercent,
          posts_pub_percent: postsPubPercent,
          posts_sched_percent: postsSchedPercent,
          is_posts_met: isPostsMet,
          lives_target: livesTarget,
          lives_completed: livesCompleted,
          lives_scheduled: livesScheduled,
          lives_covered: livesCovered,
          lives_remaining: livesRemaining,
          lives_percent: livesPercent,
          is_lives_met: isLivesMet,
          // Schedule coverage reflects active deliverables
          scheduled_slots: effectiveScheduledSlots,
          covered_slots: effectiveCoveredSlots,
          remaining_slots: effectiveRemainingSlots,
          schedule_coverage_rate: effectiveCoverageRate,
          is_fully_scheduled: isBrandFullyScheduled,
          posts_count: postsCount,
          views_count: viewsCount,
          reach_count: reachCount,
          engagement_count: engagementCount,
        };
      }

      return {
        brand_id: bId,
        brand_name: b.brand_name || b.name || `Brand #${bId}`,
        image_url: imageUrl,
        month,
        year,
        total_slots: 0,
        completed_slots: 0,
        scheduled_slots: 0,
        covered_slots: 0,
        remaining_slots: 0,
        schedule_coverage_rate: 0,
        is_fully_scheduled: false,
        missed_slots: 0,
        completion_rate: 0,
        status: 'unplanned',
        breakdown: {
          posters: { target: 0, completed: 0, scheduled: 0 },
          lives: { target: 0, completed: 0, scheduled: 0 },
          videos: { target: 0, completed: 0, scheduled: 0 },
        },
        slots,
        has_blueprint: false,
        posts_count: postsCount,
        views_count: viewsCount,
        reach_count: reachCount,
        engagement_count: engagementCount,
      };
    });

    return list;
  }, [
    allMasterBrands,
    auditList,
    allSlots,
    statsList,
    month,
    year,
    timeFilter,
    customRange,
  ]);

  // Filtered & Sorted Brands
  const filteredBrands = useMemo(() => {
    let result = [...mergedBrands];

    // Search filter
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      result = result.filter((b) => (b.brand_name || '').toLowerCase().includes(q));
    }

    // Status filter
    if (statusFilter === 'active_brands') {
      // Brand ទាំងអស់ដែលមានការផុស ឬមាន Plan ក្នុងរយៈពេលនេះ
      result = result.filter((b) => (b.posts_count > 0) || (b.has_blueprint && b.total_slots > 0));
    } else if (statusFilter === 'fully_scheduled') {
      result = result.filter((b) => b.has_blueprint && b.total_slots > 0 && (b.is_fully_scheduled || (b.covered_slots || 0) >= b.total_slots));
    } else if (statusFilter === 'needs_scheduling') {
      result = result.filter((b) => b.has_blueprint && b.total_slots > 0 && !b.is_fully_scheduled && ((b.covered_slots || 0) < b.total_slots));
    } else if (statusFilter === 'planned' || statusFilter === 'active') {
      result = result.filter((b) => b.has_blueprint && b.total_slots > 0);
    } else if (statusFilter === 'completed') {
      result = result.filter((b) => b.has_blueprint && b.completion_rate === 100 && b.total_slots > 0);
    } else if (statusFilter === 'at_risk') {
      result = result.filter((b) => b.has_blueprint && (b.missed_slots > 0 || (b.completion_rate === 0 && b.total_slots > 0)));
    } else if (statusFilter === 'on_track') {
      result = result.filter((b) => b.has_blueprint && b.missed_slots === 0 && b.completion_rate < 100 && b.total_slots > 0);
    } else if (statusFilter === 'unplanned') {
      result = result.filter((b) => !b.has_blueprint || b.total_slots === 0);
    }

    // Sorting
    return result.sort((a, b) => {
      if (sortBy === 'views_desc') return (b.views_count || 0) - (a.views_count || 0);
      if (sortBy === 'reach_desc') return (b.reach_count || 0) - (a.reach_count || 0);
      if (sortBy === 'schedule_rate') return (b.schedule_coverage_rate || 0) - (a.schedule_coverage_rate || 0);
      if (sortBy === 'completion') return (b.completion_rate || 0) - (a.completion_rate || 0);
      if (sortBy === 'slots') return (b.total_slots || 0) - (a.total_slots || 0);
      return (a.brand_name || '').localeCompare(b.brand_name || '');
    });
  }, [mergedBrands, searchTerm, statusFilter, sortBy]);

  // Aggregate Stats
  const stats = useMemo(() => {
    const activeBrands = mergedBrands.filter((b) => (b.posts_count > 0) || (b.has_blueprint && b.total_slots > 0));
    const planned = mergedBrands.filter((b) => b.has_blueprint && b.total_slots > 0);
    const fullyScheduled = planned.filter((b) => b.is_fully_scheduled || (b.total_slots > 0 && (b.covered_slots || 0) >= b.total_slots));
    const needsScheduling = planned.filter((b) => b.total_slots > 0 && !b.is_fully_scheduled && ((b.covered_slots || 0) < b.total_slots));
    const completed = planned.filter((b) => b.completion_rate === 100);
    const atRisk = planned.filter((b) => b.missed_slots > 0 || (b.completion_rate === 0 && b.total_slots > 0));
    const onTrack = planned.filter((b) => b.has_blueprint && b.missed_slots === 0 && b.completion_rate < 100 && b.total_slots > 0);
    const totalSlots = planned.reduce((acc, b) => acc + (b.total_slots || 0), 0);
    const completedSlots = planned.reduce((acc, b) => acc + (b.completed_slots || 0), 0);
    const scheduledSlots = planned.reduce((acc, b) => acc + (b.scheduled_slots || 0), 0);
    const coveredSlots = planned.reduce((acc, b) => acc + (b.covered_slots || 0), 0);
    const overallScheduleRate = totalSlots > 0 ? Math.round((coveredSlots / totalSlots) * 100) : 0;

    const totalViews = mergedBrands.reduce((acc, b) => acc + (b.views_count || 0), 0);
    const totalReach = mergedBrands.reduce((acc, b) => acc + (b.reach_count || 0), 0);
    const totalEngagement = mergedBrands.reduce((acc, b) => acc + (b.engagement_count || 0), 0);

    return {
      totalBrands: mergedBrands.length,
      activeBrandsCount: activeBrands.length,
      plannedBrands: planned.length,
      fullyScheduledBrands: fullyScheduled.length,
      needsSchedulingBrands: needsScheduling.length,
      completedBrands: completed.length,
      atRiskBrands: atRisk.length,
      onTrackBrands: onTrack.length,
      totalSlots,
      completedSlots,
      scheduledSlots,
      coveredSlots,
      overallScheduleRate,
      totalViews,
      totalReach,
      totalEngagement,
    };
  }, [mergedBrands]);

  // Dropdown options for enterprise Select component
  const statusOptions = useMemo(() => [
    { value: 'active_brands', label: `Active Brands (${stats.activeBrandsCount})` },
    { value: 'planned', label: `With Campaign Plan (${stats.plannedBrands})` },
    { value: 'on_track', label: `On Track (${stats.onTrackBrands})` },
    { value: 'at_risk', label: `At Risk / Behind (${stats.atRiskBrands})` },
    { value: 'completed', label: `Completed 100% (${stats.completedBrands})` },
    { value: 'all', label: `All Brands Catalog (${mergedBrands.length})` },
  ], [stats, mergedBrands.length]);

  const sortOptions = useMemo(() => [
    { value: 'brand_name', label: 'Sort: Brand (A-Z)' },
    { value: 'schedule_rate', label: 'Sort: Schedule Fulfillment' },
    { value: 'views_desc', label: 'Sort: Most Views' },
    { value: 'reach_desc', label: 'Sort: Most Reach' },
    { value: 'completion', label: 'Sort: Completion Rate' },
    { value: 'slots', label: 'Sort: Most Deliverables' },
  ], []);

  // Pagination Slice
  const totalPages = Math.ceil(filteredBrands.length / itemsPerPage) || 1;
  const paginatedBrands = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredBrands.slice(start, start + itemsPerPage);
  }, [filteredBrands, currentPage, itemsPerPage]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [totalPages, currentPage]);

  // Row Expand/Collapse Handler
  const toggleRowExpand = (brandId) => {
    const idStr = String(brandId);
    setExpandedBrandIds((prev) => {
      const next = new Set(prev);
      if (next.has(idStr)) {
        next.delete(idStr);
      } else {
        next.add(idStr);
      }
      return next;
    });
  };

  const handleExpandAll = () => {
    const allIds = new Set(paginatedBrands.map((b) => String(b.brand_id)));
    setExpandedBrandIds(allIds);
  };

  const handleCollapseAll = () => {
    setExpandedBrandIds(new Set());
  };

  // Deliverable Slot Mutations (Optimistic UI)
  const handleSaveSlot = async (slotData) => {
    await missionApi.updateSlot(slotData.id, {
      planned_date: slotData.planned_date,
      content_type: slotData.content_type,
      time_window: slotData.time_window,
      notes: slotData.notes,
    });
    await invalidateMissionCaches();
    setAllSlots((prev) =>
      prev.map((s) =>
        s.id === slotData.id
          ? {
            ...s,
            planned_date: slotData.planned_date,
            planned_date_str: slotData.planned_date,
            content_type: slotData.content_type,
            time_window: slotData.time_window,
            notes: slotData.notes,
          }
          : s
      )
    );
  };

  const handleDeleteSlot = async (slotId) => {
    await missionApi.deleteSlot(slotId);
    await invalidateMissionCaches();
    setAllSlots((prev) => prev.filter((s) => s.id !== slotId));
    setAuditList((prev) =>
      prev.map((a) => {
        if (a.total_slots > 0) {
          const newTotal = Math.max(0, a.total_slots - 1);
          return {
            ...a,
            total_slots: newTotal,
            completion_rate: newTotal > 0 ? Math.round((a.completed_slots / newTotal) * 100) : 0,
          };
        }
        return a;
      })
    );
  };

  const handleAddSlot = async (slotData) => {
    const res = await missionApi.createSlot(slotData);
    await invalidateMissionCaches();
    if (res?.data) {
      setAllSlots((prev) => [...prev, res.data]);
    }
    const updatedAudit = await missionApi.getMonthAudit(missionFilterParams);
    if (updatedAudit) setAuditList(updatedAudit);
  };

  // Navigation helpers preserving active date filter
  const handleNavigateToBrand = (brandId) => {
    const params = buildBrandFilterSearchParams({
      timeFilter,
      customRange,
    });
    const q = params.toString() ? `?${params.toString()}` : '';
    navigate(`/stats/brands/${brandId}${q}`, {
      state: { from: location.pathname + location.search },
    });
  };

  // Multi-select for Combined View Handlers
  const handleToggleSelectBrand = (brandId, e) => {
    if (e) e.stopPropagation();
    const bId = String(brandId);
    setSelectedBrandIds((prev) => {
      if (prev.includes(bId)) {
        return prev.filter((id) => id !== bId);
      }
      return [...prev, bId];
    });
  };

  const handleSelectAllVisible = (e) => {
    if (e) e.stopPropagation();
    const visibleIds = paginatedBrands.map((b) => String(b.brand_id));
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedBrandIds.includes(id));
    if (allSelected) {
      setSelectedBrandIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedBrandIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const isAllVisibleSelected = useMemo(() => {
    if (paginatedBrands.length === 0) return false;
    return paginatedBrands.every((b) => selectedBrandIds.includes(String(b.brand_id)));
  }, [paginatedBrands, selectedBrandIds]);

  const isSomeVisibleSelected = useMemo(() => {
    return paginatedBrands.some((b) => selectedBrandIds.includes(String(b.brand_id))) && !isAllVisibleSelected;
  }, [paginatedBrands, selectedBrandIds, isAllVisibleSelected]);

  const handleViewCombined = () => {
    if (selectedBrandIds.length === 0) return;
    const params = buildBrandFilterSearchParams({
      timeFilter,
      customRange,
      extraParams: { ids: selectedBrandIds.join(',') },
    });
    navigate(`/stats/brands/combined?${params.toString()}`, {
      state: { from: location.pathname + location.search },
    });
  };

  // Helper Badge Style for deliverables chips
  const getDeliverableChipStyle = (contentType) => {
    if (contentType === 'photo') {
      return { bg: '#f0fdf4', border: '#bbf7d0', color: '#166534', dot: '#16a34a', label: 'Poster' };
    }
    if (contentType === 'live') {
      return { bg: '#eff6ff', border: '#bfdbfe', color: '#1e40af', dot: '#2563eb', label: 'Live' };
    }
    if (contentType === 'video') {
      return { bg: '#faf5ff', border: '#e9d5ff', color: '#6b21a8', dot: '#9333ea', label: 'Video' };
    }
    return { bg: '#fef2f2', border: '#fecaca', color: '#991b1b', dot: '#ef4444', label: 'Post' };
  };

  return (
    <div style={{ marginBottom: '28px' }}>
      {/* OPERATIONS & PERFORMANCE KPI BANNER */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '12px',
          marginBottom: '20px',
        }}
      >
        {/* Active Brands */}
        <div style={{ padding: '14px 18px', backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12.5px', fontWeight: '600', color: '#64748b' }}>Active Brands</span>
            <Target size={17} color="#2563eb" />
          </div>
          {loading ? (
            <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Skeleton width="45px" height={22} borderRadius={4} />
              <Skeleton width="55px" height={14} borderRadius={3} />
            </div>
          ) : (
            <div style={{ fontSize: '22px', fontWeight: '800', color: '#0f172a', marginTop: '4px' }}>
              {stats.activeBrandsCount} <span style={{ fontSize: '12px', fontWeight: '500', color: '#94a3b8' }}>/ {stats.totalBrands} Total</span>
            </div>
          )}
        </div>

        {/* Fully Scheduled */}
        <div style={{ padding: '14px 18px', backgroundColor: '#f0fdf4', borderRadius: '12px', border: '1px solid #bbf7d0', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12.5px', fontWeight: '600', color: '#16a34a' }}>✅ គ្រប់ Target</span>
            <CheckCircle2 size={17} color="#16a34a" />
          </div>
          {loading ? (
            <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Skeleton width="40px" height={22} borderRadius={4} />
              <Skeleton width="45px" height={14} borderRadius={3} />
            </div>
          ) : (
            <div style={{ fontSize: '22px', fontWeight: '800', color: '#15803d', marginTop: '4px' }}>
              {stats.fullyScheduledBrands} <span style={{ fontSize: '12px', fontWeight: '500' }}>/ {stats.plannedBrands} brands</span>
            </div>
          )}
        </div>

        {/* Deliverables Covered */}
        <div style={{ padding: '14px 18px', backgroundColor: '#eff6ff', borderRadius: '12px', border: '1px solid #bfdbfe', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12.5px', fontWeight: '600', color: '#1d4ed8' }}>Deliverables Covered</span>
            <Clock size={17} color="#2563eb" />
          </div>
          {loading ? (
            <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Skeleton width="45px" height={22} borderRadius={4} />
              <Skeleton width="75px" height={14} borderRadius={3} />
            </div>
          ) : (
            <div style={{ fontSize: '22px', fontWeight: '800', color: '#1e40af', marginTop: '4px' }}>
              {stats.coveredSlots} <span style={{ fontSize: '12px', fontWeight: '500', color: '#60a5fa' }}>/ {stats.totalSlots} ({stats.overallScheduleRate}%)</span>
            </div>
          )}
        </div>

        {/* Total Views */}
        <div style={{ padding: '14px 18px', backgroundColor: '#faf5ff', borderRadius: '12px', border: '1px solid #e9d5ff', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12.5px', fontWeight: '600', color: '#7e22ce' }}>Total Views</span>
            <Eye size={17} color="#9333ea" />
          </div>
          {loading ? (
            <div style={{ marginTop: '8px' }}>
              <Skeleton width="65px" height={22} borderRadius={4} />
            </div>
          ) : (
            <div style={{ fontSize: '22px', fontWeight: '800', color: '#581c87', marginTop: '4px' }}>
              {stats.totalViews.toLocaleString()}
            </div>
          )}
        </div>

        {/* Total Engagement */}
        <div style={{ padding: '14px 18px', backgroundColor: '#fff1f2', borderRadius: '12px', border: '1px solid #fecdd3', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12.5px', fontWeight: '600', color: '#be123c' }}>Total Engagement</span>
            <TrendingUp size={17} color="#e11d48" />
          </div>
          {loading ? (
            <div style={{ marginTop: '8px' }}>
              <Skeleton width="65px" height={22} borderRadius={4} />
            </div>
          ) : (
            <div style={{ fontSize: '22px', fontWeight: '800', color: '#9f1239', marginTop: '4px' }}>
              {stats.totalEngagement.toLocaleString()}
            </div>
          )}
        </div>
      </div>

      {/* MASTER CARD WITH INTEGRATED TOOLBAR */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)',
          overflow: 'visible',
        }}
      >
        {/* TOOLBAR HEADER ROW */}
        <div
          style={{
            padding: '14px 18px',
            borderBottom: '1px solid #e2e8f0',
            borderTopLeftRadius: '12px',
            borderTopRightRadius: '12px',
            backgroundColor: '#ffffff',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          {/* Left: Search, Status & Sort */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: '260px', flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: '180px', maxWidth: '260px' }}>
              <Input
                type="search"
                placeholder="Search brands..."
                value={searchTerm}
                onChange={(e) => {
                  setFilter('search', e.target.value);
                  setCurrentPage(1);
                }}
                isClearable
                onClear={() => {
                  setFilter('search', '');
                  setCurrentPage(1);
                }}
                className="m-0"
                style={{ height: '38px', fontSize: '13px' }}
              />
            </div>

            {/* Status Dropdown */}
            <div style={{ minWidth: '210px' }}>
              <Select
                value={statusFilter}
                options={statusOptions}
                onChange={(e) => {
                  const val = e && typeof e === 'object' && 'target' in e ? e.target.value : e;
                  setFilter('status', val);
                  setCurrentPage(1);
                }}
                placeholder="Campaign Status"
                isClearable={false}
              />
            </div>

            {/* Sort Dropdown */}
            <div style={{ minWidth: '190px' }}>
              <Select
                value={sortBy}
                options={sortOptions}
                onChange={(e) => {
                  const val = e && typeof e === 'object' && 'target' in e ? e.target.value : e;
                  setFilter('sort', val);
                }}
                placeholder="Sort by"
                isClearable={false}
              />
            </div>
          </div>

          {/* Right: Expand/Collapse Toggle, Date Range Filter & Blueprint Button */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {/* Expand / Collapse All */}
            <Button
              variant="outline"
              size="sm"
              onClick={expandedBrandIds.size > 0 ? handleCollapseAll : handleExpandAll}
              startIcon={expandedBrandIds.size > 0 ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
              style={{
                width: '125px',
                minWidth: '125px',
                height: '38px',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: '600',
                justifyContent: 'center',
              }}
              title={expandedBrandIds.size > 0 ? 'Collapse all deliverable cards' : 'Expand all deliverable cards'}
            >
              {expandedBrandIds.size > 0 ? 'Collapse All' : 'Expand All'}
            </Button>

            {/* Smart Date Range Filter */}
            <DateRangeFilter
              value={timeFilter}
              onChange={handleTimeFilterChange}
              customRange={customRange}
              onCustomRangeChange={handleCustomRangeChange}
              minWidth="150px"
              align="auto"
            />

            {/* Plan Brand Blueprint Button */}
            <Button
              variant="primary"
              size="sm"
              startIcon={<Plus size={14} />}
              onClick={() => setActiveBlueprintModal({ isOpen: true, brandId: null })}
              style={{ height: '38px', borderRadius: '8px', fontSize: '12.5px', fontWeight: '600' }}
            >
              Plan Blueprint
            </Button>
          </div>
        </div>

        {/* UNIFIED EXPANDABLE MASTER TABLE */}
        <div style={{ overflowX: 'auto' }}>
          {loading ? (
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #e2e8f0', backgroundColor: '#f8fafc', color: '#475569', fontSize: '11.5px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  <th style={{ padding: '12px 10px', width: '42px', textAlign: 'center' }}></th>
                  <th style={{ padding: '12px 4px', width: '32px', textAlign: 'center' }}></th>
                  <th style={{ padding: '12px 16px', minWidth: '200px' }}>Brand</th>
                  <th style={{ padding: '12px 16px', minWidth: '220px' }}>Target Schedule Health</th>
                  <th style={{ padding: '12px 16px', textAlign: 'center', width: '90px' }}>Posts</th>
                  <th style={{ padding: '12px 16px', textAlign: 'center', width: '120px' }}>Views</th>
                  <th style={{ padding: '12px 16px', textAlign: 'center', width: '120px' }}>Reach</th>
                  <th style={{ padding: '12px 16px', textAlign: 'center', width: '120px' }}>Engagement</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right', minWidth: '150px' }}>Actions</th>
                </tr>
              </thead>
              <BrandUnifiedTableSkeleton rowCount={7} />
            </table>
          ) : paginatedBrands.length === 0 ? (
            <div style={{ padding: '50px 20px', textAlign: 'center', color: '#64748b' }}>
              <Target size={36} color="#94a3b8" style={{ margin: '0 auto 12px' }} />
              <div style={{ fontSize: '15px', fontWeight: '700', color: '#1e293b' }}>
                {statusFilter === 'active_brands'
                  ? `No active brands (posts or plans) found for ${planPeriod.shortLabel}`
                  : statusFilter === 'planned'
                    ? `No campaign deliverables set for ${planPeriod.shortLabel}`
                    : 'No brands match your filter'}
              </div>
              <div style={{ fontSize: '13px', color: '#94a3b8', marginTop: '4px', maxWidth: '420px', margin: '4px auto 16px' }}>
                {statusFilter === 'active_brands' || statusFilter === 'planned'
                  ? 'Click below to set up a brand schedule blueprint, or switch to view the entire brand catalog.'
                  : 'Try adjusting your search query or filter.'}
              </div>
              <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', flexWrap: 'wrap' }}>
                {hasActiveFilters && (
                  <Button
                    variant="outline"
                    startIcon={<RotateCcw size={13} />}
                    onClick={handleResetFilters}
                  >
                    Reset Filters
                  </Button>
                )}
                {(statusFilter === 'active_brands' || statusFilter === 'planned') && (
                  <>
                    <Button
                      variant="primary"
                      startIcon={<Plus size={14} />}
                      onClick={() => setActiveBlueprintModal({ isOpen: true, brandId: null })}
                    >
                      Plan a Campaign Blueprint
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setFilter('status', 'all')}
                    >
                      View All Catalog Brands ({mergedBrands.length})
                    </Button>
                  </>
                )}
              </div>
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid #e2e8f0', backgroundColor: '#f8fafc', color: '#475569', fontSize: '11.5px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  {/* Select All Checkbox */}
                  <th style={{ padding: '12px 10px', width: '42px', textAlign: 'center' }}>
                    <input
                      type="checkbox"
                      checked={isAllVisibleSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = isSomeVisibleSelected;
                      }}
                      onChange={handleSelectAllVisible}
                      style={{
                        width: '16px',
                        height: '16px',
                        cursor: 'pointer',
                        borderRadius: '4px',
                        accentColor: '#2563eb',
                      }}
                      title={isAllVisibleSelected ? 'Deselect all visible brands' : 'Select all visible brands'}
                    />
                  </th>
                  {/* Expand Chevron Column */}
                  <th style={{ padding: '12px 4px', width: '32px', textAlign: 'center' }}></th>
                  <th style={{ padding: '12px 16px', minWidth: '200px' }}>Brand</th>
                  <th style={{ padding: '12px 16px', minWidth: '220px' }}>Target Schedule Health</th>
                  <th style={{ padding: '12px 16px', textAlign: 'center', width: '90px' }}>Posts</th>
                  <th style={{ padding: '12px 16px', textAlign: 'center', width: '120px' }}>Views</th>
                  <th style={{ padding: '12px 16px', textAlign: 'center', width: '120px' }}>Reach</th>
                  <th style={{ padding: '12px 16px', textAlign: 'center', width: '120px' }}>Engagement</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right', minWidth: '150px' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedBrands.map((brand) => {
                  const bId = String(brand.brand_id);
                  const isExpanded = expandedBrandIds.has(bId);
                  const hasBlueprint = brand.has_blueprint && brand.total_slots > 0;
                  const isFullyScheduled = brand.is_fully_scheduled || (brand.total_slots > 0 && (brand.covered_slots || 0) >= brand.total_slots);
                  const scheduledSlots = brand.scheduled_slots || 0;
                  const coveredSlots = brand.covered_slots || ((brand.completed_slots || 0) + scheduledSlots);
                  const remainingSlots = brand.remaining_slots ?? Math.max(0, (brand.total_slots || 0) - coveredSlots);
                  const scheduleCoverageRate = brand.schedule_coverage_rate ?? (brand.total_slots > 0 ? Math.round((coveredSlots / brand.total_slots) * 100) : 0);
                  const publishedPercent = brand.total_slots > 0 ? Math.round(((brand.completed_slots || 0) / brand.total_slots) * 100) : 0;
                  const scheduledPercent = brand.total_slots > 0 ? Math.round((scheduledSlots / brand.total_slots) * 100) : 0;
                  const isCompleted = brand.completion_rate === 100 && hasBlueprint;
                  const isAtRisk = hasBlueprint && brand.missed_slots > 0;
                  const isSelected = selectedBrandIds.includes(bId);
                  const brandSlots = brand.slots || [];

                  return (
                    <React.Fragment key={bId}>
                      {/* MAIN COMPACT ROW */}
                      <tr
                        onClick={() => toggleRowExpand(bId)}
                        style={{
                          borderBottom: isExpanded ? 'none' : '1px solid #f1f5f9',
                          backgroundColor: isSelected ? '#eff6ff' : isExpanded ? '#f8fafc' : '#ffffff',
                          cursor: 'pointer',
                          transition: 'background-color 0.15s ease',
                        }}
                        onMouseEnter={(e) => {
                          if (!isSelected && !isExpanded) e.currentTarget.style.backgroundColor = '#fafafa';
                        }}
                        onMouseLeave={(e) => {
                          if (!isSelected && !isExpanded) e.currentTarget.style.backgroundColor = '#ffffff';
                        }}
                      >
                        {/* 0. Checkbox Column */}
                        <td style={{ padding: '14px 10px', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => handleToggleSelectBrand(bId, e)}
                            style={{
                              width: '16px',
                              height: '16px',
                              cursor: 'pointer',
                              borderRadius: '4px',
                              accentColor: '#2563eb',
                            }}
                            title={isSelected ? 'Deselect brand' : 'Select brand to combine'}
                          />
                        </td>

                        {/* 1. Expand Toggle Button */}
                        <td style={{ padding: '14px 4px', textAlign: 'center' }} onClick={(e) => { e.stopPropagation(); toggleRowExpand(bId); }}>
                          <button
                            type="button"
                            style={{
                              background: 'none',
                              border: 'none',
                              color: isExpanded ? '#2563eb' : '#94a3b8',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              padding: '2px',
                              transition: 'transform 0.2s ease',
                              transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
                            }}
                            title={isExpanded ? 'Collapse deliverables' : 'Expand deliverable dates'}
                          >
                            <ChevronRight size={18} strokeWidth={2.5} />
                          </button>
                        </td>

                        {/* 2. Brand & Logo */}
                        <td style={{ padding: '14px 16px' }}>
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              handleNavigateToBrand(brand.brand_id);
                            }}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '12px',
                              cursor: 'pointer',
                              transition: 'opacity 0.15s ease',
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.opacity = '0.75')}
                            onMouseLeave={(e) => (e.currentTarget.style.opacity = '1')}
                            title={`Click to view ${brand.brand_name} analytics detail`}
                          >
                            {/* Brand Logo Avatar */}
                            {brand.image_url ? (
                              <img
                                src={brand.image_url}
                                alt={brand.brand_name}
                                style={{
                                  width: '36px',
                                  height: '36px',
                                  borderRadius: '8px',
                                  objectFit: 'contain',
                                  backgroundColor: '#ffffff',
                                  border: '1px solid #e2e8f0',
                                  padding: '2px',
                                  flexShrink: 0,
                                  boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                                }}
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                  if (e.currentTarget.nextSibling) {
                                    e.currentTarget.nextSibling.style.display = 'flex';
                                  }
                                }}
                              />
                            ) : null}
                            <div
                              style={{
                                width: '36px',
                                height: '36px',
                                borderRadius: '8px',
                                backgroundColor: '#eff6ff',
                                border: '1px solid #bfdbfe',
                                color: '#2563eb',
                                fontWeight: '800',
                                fontSize: '13px',
                                display: brand.image_url ? 'none' : 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                                textTransform: 'uppercase',
                                boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                              }}
                            >
                              {(brand.brand_name || 'B').slice(0, 2).trim()}
                            </div>

                            {/* Brand Name */}
                            <span style={{ fontWeight: '800', color: '#0f172a', fontSize: '14.5px' }}>
                              {brand.brand_name}
                            </span>
                          </div>
                        </td>

                        {/* 3. Target & Schedule Health (Option 3: Split Tracks) */}
                        <td style={{ padding: '12px 16px', minWidth: '220px' }}>
                          {hasBlueprint && ((brand.posts_target || 0) > 0 || (brand.lives_target || 0) > 0) ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                              {/* Row 1: Schedulable Posts (shown only if brand has Posts quota) */}
                              {brand.posts_target > 0 && (
                                <div>
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '3px' }}>
                                    <span style={{ fontSize: '11px', fontWeight: '700', color: '#334155' }}>
                                      Posts: {brand.posts_covered || 0} / {brand.posts_target || 0}
                                    </span>
                                    <span style={{ fontSize: '11px', fontWeight: '800', color: '#2563eb' }}>
                                      {brand.posts_percent || 0}%
                                    </span>
                                  </div>
                                  <div style={{ width: '100%', height: '6px', backgroundColor: '#e2e8f0', borderRadius: '3px', overflow: 'hidden', display: 'flex' }}>
                                    <div
                                      style={{ width: `${brand.posts_pub_percent || 0}%`, height: '100%', backgroundColor: '#10b981' }}
                                      title={`Published: ${brand.posts_completed || 0}/${brand.posts_target || 0} (${brand.posts_pub_percent || 0}%)`}
                                    />
                                    <div
                                      style={{ width: `${brand.posts_sched_percent || 0}%`, height: '100%', backgroundColor: '#3b82f6' }}
                                      title={`Scheduled: ${brand.posts_scheduled || 0}/${brand.posts_target || 0} (${brand.posts_sched_percent || 0}%)`}
                                    />
                                  </div>
                                </div>
                              )}

                              {/* Row 2: Live Streams (shown only if brand has Live quota) */}
                              {brand.lives_target > 0 && (
                                <div>
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '3px' }}>
                                    <span style={{ fontSize: '11px', fontWeight: '700', color: '#be123c' }}>
                                      Lives: {brand.lives_covered || 0} / {brand.lives_target || 0}
                                    </span>
                                    <span style={{ fontSize: '11px', fontWeight: '800', color: '#e11d48' }}>
                                      {brand.lives_percent || 0}%
                                    </span>
                                  </div>
                                  <div style={{ width: '100%', height: '5px', backgroundColor: '#fecdd3', borderRadius: '3px', overflow: 'hidden' }}>
                                    <div
                                      style={{ width: `${brand.lives_percent || 0}%`, height: '100%', background: 'linear-gradient(90deg, #f43f5e 0%, #e11d48 100%)' }}
                                      title={`Lives Completed: ${brand.lives_completed || 0}/${brand.lives_target || 0} (${brand.lives_percent || 0}%)`}
                                    />
                                  </div>
                                </div>
                              )}
                            </div>
                          ) : (
                            <span style={{ color: '#94a3b8', fontSize: '16px', fontWeight: '600', paddingLeft: '4px' }}>—</span>
                          )}
                        </td>

                        {/* 4. Posts */}
                        <td style={{ padding: '14px 16px', textAlign: 'center', fontWeight: '700', color: '#0f172a' }}>
                          {(brand.posts_count || 0).toLocaleString()}
                        </td>

                        {/* 5. Views */}
                        <td style={{ padding: '14px 16px', textAlign: 'center', fontWeight: '700', color: '#2563eb' }}>
                          {(brand.views_count || 0).toLocaleString()}
                        </td>

                        {/* 6. Reach */}
                        <td style={{ padding: '14px 16px', textAlign: 'center', fontWeight: '700', color: '#16a34a' }}>
                          {(brand.reach_count || 0).toLocaleString()}
                        </td>

                        {/* 7. Engagement */}
                        <td style={{ padding: '14px 16px', textAlign: 'center', fontWeight: '700', color: '#db2777' }}>
                          {(brand.engagement_count || 0).toLocaleString()}
                        </td>

                        {/* 8. Actions */}
                        <td style={{ padding: '14px 16px', textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px' }}>
                            <Button
                              variant="outline"
                              size="sm"
                              startIcon={<Calendar size={12} />}
                              onClick={() => navigate(`/calendar?brand_id=${brand.brand_id}&month=${month}&year=${year}`)}
                              style={{ height: '30px', fontSize: '11.5px', padding: '0 8px', borderRadius: '6px' }}
                              title={`Open ${brand.brand_name} Calendar for ${monthNames[month - 1]} ${year}`}
                            >
                              Calendar
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              startIcon={<Eye size={12} />}
                              onClick={() => handleNavigateToBrand(brand.brand_id)}
                              style={{ height: '30px', fontSize: '11.5px', padding: '0 8px', borderRadius: '6px' }}
                              title="View full Brand Detail Analytics"
                            >
                              Details
                            </Button>
                          </div>
                        </td>
                      </tr>

                      {/* EXPANDABLE ACCORDION DRAWER (DELIVERABLES TIMELINE & CHIPS) */}
                      {isExpanded && (
                        <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0' }}>
                          <td colSpan="9" style={{ padding: '0 24px 20px 52px' }}>
                            <div
                              style={{
                                backgroundColor: '#ffffff',
                                border: '1px solid #cbd5e1',
                                borderRadius: '10px',
                                padding: '16px 20px',
                                boxShadow: '0 2px 4px rgba(0,0,0,0.02)',
                              }}
                            >
                              {/* Accordion Header: Format Breakdown & Actions */}
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  flexWrap: 'wrap',
                                  gap: '12px',
                                  marginBottom: '14px',
                                  borderBottom: '1px solid #f1f5f9',
                                  paddingBottom: '12px',
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
                                  <div style={{ fontSize: '13px', fontWeight: '800', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <Target size={15} color="#2563eb" />
                                    <span>Campaign Deliverables • {planPeriod.shortLabel}</span>
                                  </div>

                                  {/* Format Quotas Breakdown */}
                                  {brand.breakdown && (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                      <span style={{ fontSize: '11px', fontWeight: '600', color: '#166534', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', padding: '2px 8px', borderRadius: '12px' }}>
                                        Posters: {brand.breakdown.posters.completed} / {brand.breakdown.posters.target}
                                      </span>
                                      <span style={{ fontSize: '11px', fontWeight: '600', color: '#1e40af', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', padding: '2px 8px', borderRadius: '12px' }}>
                                        Live: {brand.breakdown.lives.completed} / {brand.breakdown.lives.target}
                                      </span>
                                      <span style={{ fontSize: '11px', fontWeight: '600', color: '#6b21a8', backgroundColor: '#faf5ff', border: '1px solid #e9d5ff', padding: '2px 8px', borderRadius: '12px' }}>
                                        Videos: {brand.breakdown.videos.completed} / {brand.breakdown.videos.target}
                                      </span>
                                    </div>
                                  )}
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    startIcon={<Plus size={13} />}
                                    onClick={() =>
                                      setActiveAddSlotModal({
                                        isOpen: true,
                                        brandId: brand.brand_id,
                                        brandName: brand.brand_name,
                                        initialDate: '',
                                      })
                                    }
                                    style={{ height: '28px', fontSize: '11.5px', padding: '0 8px', borderRadius: '6px' }}
                                  >
                                    Add Date
                                  </Button>

                                  <Button
                                    variant="outline"
                                    size="sm"
                                    startIcon={<Edit3 size={12} />}
                                    onClick={() =>
                                      setActiveBlueprintModal({
                                        isOpen: true,
                                        brandId: brand.brand_id,
                                      })
                                    }
                                    style={{ height: '28px', fontSize: '11.5px', padding: '0 8px', borderRadius: '6px' }}
                                  >
                                    Edit Blueprint
                                  </Button>
                                </div>
                              </div>

                              {/* Deliverable Date Chips (Interactive Click-to-Reschedule) */}
                              {brandSlots.length === 0 ? (
                                <div style={{ fontSize: '12.5px', color: '#94a3b8', fontStyle: 'italic', padding: '8px 0' }}>
                                  No deliverable dates scheduled yet for this month. Click <strong>+ Add Date</strong> or <strong>Edit Blueprint</strong> to schedule content posts.
                                </div>
                              ) : (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                                  {brandSlots.map((slot) => {
                                    const style = getDeliverableChipStyle(slot.content_type);
                                    const isDone = slot.computed_status === 'completed' || slot.computed_status === 'compensated';
                                    const isMissed = slot.computed_status === 'missed';

                                    const dateObj = slot.planned_date_str ? new Date(slot.planned_date_str + 'T00:00:00') : null;
                                    const includeYear =
                                      timeFilter === 'all' ||
                                      (dateObj && dateObj.getFullYear() !== new Date().getFullYear());
                                    const formattedDate = dateObj && !isNaN(dateObj.getTime())
                                      ? dateObj.toLocaleDateString('en-US', {
                                        month: 'short',
                                        day: 'numeric',
                                        ...(includeYear ? { year: 'numeric' } : {}),
                                      })
                                      : (slot.planned_date_str || 'No date');

                                    return (
                                      <div
                                        key={slot.id}
                                        onClick={() =>
                                          setActiveSlotPopover({
                                            isOpen: true,
                                            slot,
                                            brandName: brand.brand_name,
                                          })
                                        }
                                        style={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '6px',
                                          padding: '5px 10px',
                                          borderRadius: '8px',
                                          fontSize: '12px',
                                          fontWeight: '600',
                                          backgroundColor: isDone ? '#dcfce7' : (isMissed ? '#fee2e2' : style.bg),
                                          border: `1px solid ${isDone ? '#86efac' : (isMissed ? '#fca5a5' : style.border)}`,
                                          color: isDone ? '#15803d' : (isMissed ? '#b91c1c' : style.color),
                                          cursor: 'pointer',
                                          boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                                          transition: 'all 0.15s ease',
                                        }}
                                        title={`Click to reschedule or change deliverable format (${style.label})`}
                                      >
                                        <span
                                          style={{
                                            width: '6px',
                                            height: '6px',
                                            borderRadius: '50%',
                                            backgroundColor: isDone ? '#16a34a' : (isMissed ? '#dc2626' : style.dot),
                                          }}
                                        />
                                        <span>
                                          [{style.label}] {formattedDate}
                                        </span>
                                        {isDone && <span style={{ fontSize: '11px' }}>✅</span>}
                                        {isMissed && <span style={{ fontSize: '11px' }}>⚠️</span>}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* PAGINATION CONTROLS */}
        {!loading && filteredBrands.length > 0 && (
          <TablePagination
            currentPage={currentPage}
            totalItems={filteredBrands.length}
            pageSize={itemsPerPage}
            onPageChange={setCurrentPage}
            onPageSizeChange={handlePageSizeChange}
            itemLabel="brands"
          />
        )}
      </div>

      {/* FLOATING ACTION BAR FOR MULTI-SELECT COMBINE */}
      {selectedBrandIds.length > 0 && (
        <div
          className="brand-floating-selection-bar"
          style={{
            position: 'fixed',
            bottom: '24px',
            left: '50%',
            transform: 'translateX(-50%)',
            backgroundColor: '#0f172a',
            color: 'white',
            padding: '10px 20px',
            borderRadius: '16px',
            boxShadow: '0 12px 32px rgba(15, 23, 42, 0.35)',
            display: 'flex',
            alignItems: 'center',
            gap: '16px',
            zIndex: 1000,
            maxWidth: '92vw',
            border: '1px solid rgba(255, 255, 255, 0.1)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span
              style={{
                backgroundColor: '#2563eb',
                color: 'white',
                borderRadius: '20px',
                padding: '2px 9px',
                fontSize: '12px',
                fontWeight: '700',
              }}
            >
              {selectedBrandIds.length}
            </span>
            <span style={{ fontSize: '13.5px', fontWeight: '600', whiteSpace: 'nowrap' }}>
              {selectedBrandIds.length === 1 ? 'Brand Selected' : 'Brands Selected'}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Button
              variant="primary"
              size="sm"
              startIcon={<Layers size={14} />}
              onClick={handleViewCombined}
              style={{
                height: '34px',
                fontSize: '12.5px',
                fontWeight: '600',
                padding: '0 14px',
                borderRadius: '8px',
              }}
            >
              {selectedBrandIds.length > 1 ? 'View Combined Detail' : 'View Detail'}
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelectedBrandIds([])}
              style={{
                color: '#94a3b8',
                height: '34px',
                fontSize: '12px',
                padding: '0 10px',
              }}
            >
              Clear
            </Button>
          </div>
        </div>
      )}

      {/* POPUP: Reschedule Slot Popover */}
      <SlotDatePopover
        isOpen={activeSlotPopover.isOpen}
        slot={activeSlotPopover.slot}
        brandName={activeSlotPopover.brandName}
        onClose={() => setActiveSlotPopover({ isOpen: false, slot: null, brandName: '' })}
        onSave={handleSaveSlot}
        onDelete={handleDeleteSlot}
      />

      {/* MODAL: Add Single Deliverable Slot */}
      <AddSlotModal
        isOpen={activeAddSlotModal.isOpen}
        brandId={activeAddSlotModal.brandId}
        brandName={activeAddSlotModal.brandName}
        month={month}
        year={year}
        initialDate={activeAddSlotModal.initialDate}
        onClose={() => setActiveAddSlotModal({ isOpen: false, brandId: null, brandName: '', initialDate: '' })}
        onSave={handleAddSlot}
      />

      {/* MODAL: Configure Brand Blueprint */}
      <SetMissionModal
        isOpen={activeBlueprintModal.isOpen}
        initialBrandId={activeBlueprintModal.brandId}
        initialMonth={month}
        initialYear={year}
        onClose={() => setActiveBlueprintModal({ isOpen: false, brandId: null })}
        onSaved={() => {
          invalidateMissionCaches();
        }}
      />
    </div>
  );
};
