/**
 * Centralized Query Keys Factory
 * Provides consistent, type-safe query keys for TanStack Query caching and invalidation.
 */
export const queryKeys = {
  brands: {
    all: ['brands'],
    detail: (id) => ['brands', 'detail', String(id)],
  },
  pages: {
    all: ['pages'],
  },
  posts: {
    all: ['posts'],
    list: (filters = {}) => ['posts', 'list', filters],
    detail: (id) => ['posts', 'detail', String(id)],
    summary: (filters = {}) => ['posts', 'summary', filters],
  },
  missions: {
    all: ['missions'],
    brands: (month, year) => ['missions', 'brands', { month, year }],
    slots: (brandId = 'all', monthOrFilter, year) =>
      typeof monthOrFilter === 'object' && monthOrFilter !== null
        ? ['missions', 'slots', { brandId: String(brandId), ...monthOrFilter }]
        : ['missions', 'slots', { brandId: String(brandId), month: monthOrFilter, year }],
    audit: (monthOrFilter, year) =>
      typeof monthOrFilter === 'object' && monthOrFilter !== null
        ? ['missions', 'audit', monthOrFilter]
        : ['missions', 'audit', { month: monthOrFilter, year }],
  },
  statistics: {
    all: ['statistics'],
    brand: (brandId, range) => ['statistics', 'brand', String(brandId), range],
    dashboard: (range, platform) => ['statistics', 'dashboard', { range, platform }],
  },
};

