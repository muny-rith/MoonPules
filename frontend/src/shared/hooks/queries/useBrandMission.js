import { useQuery } from '@tanstack/react-query';
import * as missionApi from '../../../features/missions/api/missionApi';

/**
 * High-performance TanStack Query hook for Brand Mission & Deliverables.
 * Supports either (brandId, month, year) or (brandId, { startDate, endDate, range }).
 */
export const useBrandMission = (brandId, monthOrFilter, year, options = {}) => {
  const isFilterObj = typeof monthOrFilter === 'object' && monthOrFilter !== null;
  const resolvedOptions = isFilterObj ? (year || {}) : options;
  const hasRangeFilter = isFilterObj
    ? Boolean(monthOrFilter.startDate || monthOrFilter.endDate || monthOrFilter.range === 'all')
    : Boolean(monthOrFilter && year);

  return useQuery({
    queryKey: isFilterObj
      ? ['missions', 'detail', String(brandId), monthOrFilter]
      : ['missions', 'detail', String(brandId), monthOrFilter, year],
    queryFn: () => missionApi.getMission(brandId, monthOrFilter, isFilterObj ? undefined : year),
    staleTime: 2 * 60 * 1000,
    enabled: Boolean(brandId && hasRangeFilter),
    ...resolvedOptions,
  });
};

