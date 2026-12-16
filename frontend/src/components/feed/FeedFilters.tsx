import React from 'react';
import { Search, X } from "../ui/icons";

export interface FeedFiltersProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  shownCount: number;
  totalCount: number;
  isSearching?: boolean;
}

export default function FeedFilters({
  searchQuery,
  onSearchChange,
  shownCount,
  totalCount,
  isSearching = false,
}: FeedFiltersProps) {
  return (
    <div className="bg-white rounded-2xl border border-[#E5E7EB] p-4 sm:p-5 shadow-2xs space-y-3 text-left">
      <label
        htmlFor="explore-org-search"
        className="text-xs font-bold uppercase tracking-wider text-[#14334A] block"
      >
        Search by organization name
      </label>

      <div className="relative">
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8] pointer-events-none">
          <Search size={16} />
        </span>
        <input
          id="explore-org-search"
          type="text"
          placeholder="Search by organization name..."
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          className="w-full bg-[#FAF9F6] text-xs sm:text-sm text-[#183047] placeholder-[#94A3B8] rounded-xl pl-10 pr-9 py-2.5 border border-[#E5E7EB] focus:border-[#70A1A8] focus:ring-2 focus:ring-[#70A1A8]/20 outline-none transition-all"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Clear organization search"
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#14334A] p-0.5 rounded cursor-pointer"
          >
            <X size={14} />
          </button>
        )}
      </div>

      <div className="flex items-center justify-between text-xs text-[#64748B] pt-1 border-t border-[#F1F5F9]">
        <span>
          {isSearching
            ? 'Searching organizations...'
            : `Showing ${shownCount} of ${totalCount} published ${totalCount === 1 ? 'brief' : 'briefs'}`}
        </span>
        {searchQuery.trim() && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            className="font-semibold text-[#14334A] hover:underline cursor-pointer"
          >
            Clear search
          </button>
        )}
      </div>
    </div>
  );
}
