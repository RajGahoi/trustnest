import React from 'react';
import { SlidersHorizontal, RotateCcw, ShieldCheck, X, MapPin, CheckSquare, Square } from 'lucide-react';
import { store } from '../../mock/store';
import { CITY_HIERARCHY } from '../../mock/locations';

export interface FilterState {
  categorySlug: string;
  city: string;
  locality?: string;
  minPrice: number;
  maxPrice: number;
  minTrustScore: number;
  sellerType: string;
  sortBy: string;
  reraOnly?: boolean;
  ownershipType?: string;
  minArea?: number;
  maxArea?: number;
  dynamicAttrs: Record<string, string>;
  minBedrooms?: number;
  minBathrooms?: number;
  minBalconies?: number;
  minCarpetArea?: number;
  facing?: string;
  availability?: string;
  amenities?: string[];
  roadFacingOnly?: boolean;
}

interface FilterPanelProps {
  filters: FilterState;
  onChangeFilters: (newFilters: FilterState) => void;
  onResetFilters: () => void;
  resultsCount: number;
  isMobileSheet?: boolean;
  onCloseMobileSheet?: () => void;
}

export const FilterPanel: React.FC<FilterPanelProps> = ({
  filters,
  onChangeFilters,
  onResetFilters,
  resultsCount,
  isMobileSheet = false,
  onCloseMobileSheet
}) => {
  const categories = store.getCategories();
  const selectedCategoryObj = store.getCategoryBySlug(filters.categorySlug);

  // Available localities for chosen city
  const cityHierarchyObj = CITY_HIERARCHY.find(c => c.city.toLowerCase() === filters.city.toLowerCase());
  const availableLocalities = cityHierarchyObj ? cityHierarchyObj.localities : [];

  const handleDynamicAttrChange = (key: string, value: string) => {
    const updated = { ...filters.dynamicAttrs };
    if (value) {
      updated[key] = value;
    } else {
      delete updated[key];
    }
    onChangeFilters({ ...filters, dynamicAttrs: updated });
  };

  const handlePricePreset = (min: number, max: number) => {
    onChangeFilters({ ...filters, minPrice: min, maxPrice: max });
  };

  const content = (
    <div className="bg-cream-50 rounded-3xl p-6 border border-navy-900/10 shadow-trust space-y-6 text-navy-900">
      {/* Header */}
      <div className="flex items-center justify-between pb-4 border-b border-navy-900/10">
        <div className="flex items-center gap-2 font-extrabold text-lg text-navy-900">
          <SlidersHorizontal className="w-5 h-5 text-orange-500" />
          <span>Filters & Facets</span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onResetFilters}
            className="text-xs font-bold text-navy-700 hover:text-orange-500 flex items-center gap-1 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
          {isMobileSheet && onCloseMobileSheet && (
            <button type="button" onClick={onCloseMobileSheet} className="p-1 text-navy-900 cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* City & Locality Filter */}
      <div className="space-y-2">
        <label className="block text-xs font-bold uppercase tracking-wider text-navy-900 flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-orange-500" />
          Location (City & Locality)
        </label>
        <select
          value={filters.city}
          onChange={e => onChangeFilters({ ...filters, city: e.target.value, locality: '' })}
          className="w-full px-3.5 py-2.5 bg-white border border-navy-900/15 rounded-xl text-xs font-bold text-navy-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
        >
          <option value="All Cities">All Cities (Across India)</option>
          {store.getCitiesWithCounts().map(c => (
            <option key={c.city} value={c.city}>{c.city} ({c.count})</option>
          ))}
        </select>

        {availableLocalities.length > 0 && (
          <select
            value={filters.locality || ''}
            onChange={e => onChangeFilters({ ...filters, locality: e.target.value })}
            className="w-full px-3.5 py-2 bg-white border border-navy-900/15 rounded-xl text-xs font-medium text-navy-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
          >
            <option value="">All Localities in {filters.city}</option>
            {availableLocalities.map(loc => (
              <option key={loc} value={loc}>{loc}</option>
            ))}
          </select>
        )}
      </div>

      {/* Category Select */}
      <div>
        <label className="block text-xs font-bold uppercase tracking-wider text-navy-900 mb-2">
          Marketplace Category
        </label>
        <select
          value={filters.categorySlug}
          onChange={e => onChangeFilters({ ...filters, categorySlug: e.target.value, dynamicAttrs: {} })}
          className="w-full px-3.5 py-2.5 bg-white border border-navy-900/15 rounded-xl text-xs font-bold text-navy-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
        >
          <option value="all">All Categories (Unified Search)</option>
          {categories.map(cat => (
            <option key={cat.slug} value={cat.slug}>{cat.name}</option>
          ))}
        </select>
      </div>

      {/* Indian Budget Presets */}
      <div>
        <label className="block text-xs font-bold uppercase tracking-wider text-navy-900 mb-2">
          Price Range (INR)
        </label>
        <div className="grid grid-cols-2 gap-1.5 text-xs font-semibold mb-2">
          {[
            { label: 'Under ₹50 L', min: 0, max: 5000000 },
            { label: '₹50 L - ₹1.5 Cr', min: 5000000, max: 15000000 },
            { label: '₹1.5 Cr - ₹3 Cr', min: 15000000, max: 30000000 },
            { label: 'Above ₹3 Cr', min: 30000000, max: 500000000 }
          ].map((preset, idx) => {
            const isMatch = filters.minPrice === preset.min && filters.maxPrice === preset.max;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handlePricePreset(preset.min, preset.max)}
                className={`py-1.5 px-2 rounded-lg border text-center transition-all cursor-pointer text-[11px] ${
                  isMatch
                    ? 'bg-navy-900 text-white font-bold border-orange-500 shadow-sm'
                    : 'bg-white border-navy-900/10 hover:bg-cream-200'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Trust Threshold Filter */}
      <div className="p-4 bg-navy-900 text-cream-50 rounded-2xl border border-orange-500/30">
        <div className="flex items-center justify-between text-xs font-bold mb-2">
          <span className="flex items-center gap-1.5 text-amber-soft">
            <ShieldCheck className="w-4 h-4 text-orange-500" />
            Minimum Trust Score
          </span>
          <span className="text-orange-500 font-mono text-sm font-extrabold">
            {filters.minTrustScore}+ / 100
          </span>
        </div>
        <input
          type="range"
          min="0"
          max="95"
          step="5"
          value={filters.minTrustScore}
          onChange={e => onChangeFilters({ ...filters, minTrustScore: Number(e.target.value) })}
          className="w-full accent-orange-500 cursor-pointer"
        />
        <div className="flex justify-between text-[10px] text-gray-300 mt-1">
          <span>0 (All)</span>
          <span>80 (Gold)</span>
          <span>90+ (Platinum)</span>
        </div>
      </div>

      {/* Real Estate Specific Facets (RERA & Ownership) */}
      {(filters.categorySlug === 'all' || filters.categorySlug === 'property') && (
        <div className="space-y-3 pt-3 border-t border-navy-900/10">
          <label className="block text-xs font-bold uppercase tracking-wider text-navy-900">
            Real Estate Legal & Approvals
          </label>

          <label
            onClick={() => onChangeFilters({ ...filters, reraOnly: !filters.reraOnly })}
            className="flex items-center gap-2 p-2.5 bg-white rounded-xl border border-navy-900/10 cursor-pointer text-xs font-bold hover:bg-cream-100 transition-colors"
          >
            {filters.reraOnly ? (
              <CheckSquare className="w-4 h-4 text-trust-green flex-shrink-0" />
            ) : (
              <Square className="w-4 h-4 text-gray-400 flex-shrink-0" />
            )}
            <span>Show RERA Approved Projects Only</span>
          </label>

          <div>
            <label className="block text-[11px] font-semibold text-navy-700 mb-1">
              Title / Ownership Type
            </label>
            <select
              value={filters.ownershipType || ''}
              onChange={e => onChangeFilters({ ...filters, ownershipType: e.target.value })}
              className="w-full px-3 py-2 bg-white border border-navy-900/15 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500"
            >
              <option value="">Any Ownership (Freehold / Leasehold)</option>
              <option value="FREEHOLD">Freehold (Complete Ownership)</option>
              <option value="LEASEHOLD">Leasehold (Authority 99-yr Lease)</option>
              <option value="COOPERATIVE">Cooperative Housing Society</option>
            </select>
          </div>
        </div>
      )}

      {/* Dynamic Category Attributes */}
      {selectedCategoryObj && selectedCategoryObj.attributes.length > 0 && (
        <div className="space-y-4 pt-2 border-t border-navy-900/10">
          <label className="block text-xs font-bold uppercase tracking-wider text-navy-900">
            {selectedCategoryObj.name} Specs
          </label>

          {selectedCategoryObj.attributes.filter(a => a.filterable).map(attr => (
            <div key={attr.id}>
              <label className="block text-xs font-semibold text-navy-700 mb-1">
                {attr.label}
              </label>

              {attr.type === 'enum' && attr.options ? (
                <select
                  value={filters.dynamicAttrs[attr.key] || ''}
                  onChange={e => handleDynamicAttrChange(attr.key, e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-navy-900/15 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500"
                >
                  <option value="">Any {attr.label}</option>
                  {attr.options.map(opt => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  placeholder={`Filter by ${attr.label}`}
                  value={filters.dynamicAttrs[attr.key] || ''}
                  onChange={e => handleDynamicAttrChange(attr.key, e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-navy-900/15 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              )}
            </div>
          ))}
        </div>
      )}

      {/* Property features */}
      <div className="space-y-3 pt-2 border-t border-navy-900/10">
        <label className="block text-xs font-bold uppercase tracking-wider text-navy-900">Property features</label>
        <div className="grid grid-cols-2 gap-2">
          <select aria-label="Minimum bedrooms" value={filters.minBedrooms || ''} onChange={e => onChangeFilters({ ...filters, minBedrooms: e.target.value ? Number(e.target.value) : undefined })}
            className="w-full px-3 py-2 bg-white border border-navy-900/15 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500">
            <option value="">Any bedrooms</option>
            {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}+ bedrooms</option>)}
          </select>
          <select aria-label="Minimum bathrooms" value={filters.minBathrooms || ''} onChange={e => onChangeFilters({ ...filters, minBathrooms: e.target.value ? Number(e.target.value) : undefined })}
            className="w-full px-3 py-2 bg-white border border-navy-900/15 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500">
            <option value="">Any bathrooms</option>
            {[1, 2, 3, 4].map(n => <option key={n} value={n}>{n}+ bathrooms</option>)}
          </select>
          <select aria-label="Facing" value={filters.facing || ''} onChange={e => onChangeFilters({ ...filters, facing: e.target.value || undefined })}
            className="w-full px-3 py-2 bg-white border border-navy-900/15 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500">
            <option value="">Any facing</option>
            {['East', 'West', 'North', 'South', 'North-East', 'North-West', 'South-East', 'South-West'].map(f => <option key={f} value={f}>{f}</option>)}
          </select>
          <select aria-label="Availability" value={filters.availability || ''} onChange={e => onChangeFilters({ ...filters, availability: e.target.value || undefined })}
            className="w-full px-3 py-2 bg-white border border-navy-900/15 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500">
            <option value="">Any availability</option>
            {['Ready to move', 'Under construction', 'Available from next month'].map(a => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <select aria-label="Minimum balconies" value={filters.minBalconies || ''} onChange={e => onChangeFilters({ ...filters, minBalconies: e.target.value ? Number(e.target.value) : undefined })}
            className="w-full px-3 py-2 bg-white border border-navy-900/15 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500">
            <option value="">Any balconies</option>
            {[1, 2, 3].map(n => <option key={n} value={n}>{n}+ balconies</option>)}
          </select>
          <input aria-label="Minimum carpet area in square feet" type="number" min={0} inputMode="numeric" placeholder="Min carpet (sq.ft)" value={filters.minCarpetArea || ''}
            onChange={e => onChangeFilters({ ...filters, minCarpetArea: e.target.value ? Number(e.target.value) : undefined })}
            className="w-full px-3 py-2 bg-white border border-navy-900/15 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500" />
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-navy-700 cursor-pointer">
          <input type="checkbox" checked={Boolean(filters.roadFacingOnly)} onChange={e => onChangeFilters({ ...filters, roadFacingOnly: e.target.checked || undefined })} className="accent-orange-500 w-4 h-4" />
          Road facing only
        </label>
        <div className="flex flex-wrap gap-1.5">
          {['Lift', 'Power backup', 'Parking', 'Gym', 'Swimming pool', 'Security', 'Park', 'Clubhouse', 'Water supply', 'Gated society'].map(a => {
            const on = (filters.amenities || []).includes(a);
            return (
              <button key={a} type="button" aria-pressed={on}
                onClick={() => {
                  const next = on ? (filters.amenities || []).filter(x => x !== a) : [...(filters.amenities || []), a];
                  onChangeFilters({ ...filters, amenities: next.length ? next : undefined });
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer transition-colors ${on ? 'bg-navy-900 text-white border-navy-900' : 'bg-white text-navy-800 border-navy-900/15 hover:border-orange-500'}`}>
                {a}
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-navy-600">Listings that don&apos;t state a feature are hidden when you filter on it.</p>
      </div>

      {/* Seller Type Filter */}
      <div>
        <label className="block text-xs font-bold uppercase tracking-wider text-navy-900 mb-2">
          Seller Verification Status
        </label>
        <div className="grid grid-cols-2 gap-2 text-xs font-medium">
          {[
            { id: 'ALL', label: 'All Sellers' },
            { id: 'OWNER', label: 'Direct Owner' },
            { id: 'BUILDER', label: 'Verified Builder' },
            { id: 'DEALER', label: 'Certified Dealer' },
          ].map(type => (
            <button
              key={type.id}
              type="button"
              onClick={() => onChangeFilters({ ...filters, sellerType: type.id })}
              className={`p-2.5 rounded-xl border text-center transition-all ${
                filters.sellerType === type.id
                  ? 'bg-navy-900 text-white font-bold border-orange-500 shadow-sm'
                  : 'bg-white border-navy-900/10 text-navy-900 hover:border-navy-900/30'
              }`}
            >
              {type.label}
            </button>
          ))}
        </div>
      </div>

      {/* Sort By */}
      <div>
        <label className="block text-xs font-bold uppercase tracking-wider text-navy-900 mb-2">
          Sort Marketplace By
        </label>
        <select
          value={filters.sortBy}
          onChange={e => onChangeFilters({ ...filters, sortBy: e.target.value })}
          className="w-full px-3.5 py-2.5 bg-white border border-navy-900/15 rounded-xl text-xs font-semibold text-navy-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
        >
          <option value="trust-desc">Trust Score (High to Low)</option>
          <option value="price-asc">Price (Low to High)</option>
          <option value="price-desc">Price (High to Low)</option>
          <option value="newest">Newest Verified First</option>
        </select>
      </div>

      {/* Mobile Sticky Submit */}
      {isMobileSheet && (
        <button
          type="button"
          onClick={onCloseMobileSheet}
          className="w-full py-3.5 bg-orange-500 text-white font-extrabold rounded-2xl text-sm shadow-orange-glow cursor-pointer"
        >
          Show {resultsCount} Verified Results
        </button>
      )}
    </div>
  );

  if (isMobileSheet) {
    return (
      <div className="fixed inset-0 z-50 bg-navy-950/70 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
        <div className="bg-cream-50 w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-2 animate-slideUp">
          {content}
        </div>
      </div>
    );
  }

  return content;
};
