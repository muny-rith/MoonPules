import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '../../utils/queryKeys';
import * as missionApi from '../../../features/missions/api/missionApi';

export const useCalendarSlots = (brandId = 'all', monthOrFilter, year, options = {}) => {
  const isFilterObj = typeof monthOrFilter === 'object' && monthOrFilter !== null;
  const resolvedOptions = isFilterObj ? (year || {}) : options;
  const isEnabled = isFilterObj
    ? Boolean(monthOrFilter.startDate || monthOrFilter.endDate || monthOrFilter.range === 'all')
    : Boolean(monthOrFilter && year);

  return useQuery({
    queryKey: queryKeys.missions.slots(brandId, monthOrFilter, isFilterObj ? undefined : year),
    queryFn: () => missionApi.getCalendarSlots(brandId, monthOrFilter, isFilterObj ? undefined : year),
    staleTime: 2 * 60 * 1000, // 2 minutes fresh cache
    select: (data) => (Array.isArray(data) ? data : []),
    enabled: isEnabled,
    ...resolvedOptions,
  });
};

