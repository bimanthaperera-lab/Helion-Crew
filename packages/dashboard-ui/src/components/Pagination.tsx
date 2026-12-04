import React from 'react';
import { IconChevronLeft, IconChevronRight } from './Icons.js';

export interface PaginationProps {
  totalItems: number;
  currentPage: number;
  pageSize: number;
  pageSizeOptions?: number[];
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  itemLabel?: string;
}

function buildPageRange(currentPage: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p += 1) pages.push(p);
  if (end < totalPages - 1) pages.push('ellipsis');

  pages.push(totalPages);
  return pages;
}

export const Pagination: React.FC<PaginationProps> = ({
  totalItems,
  currentPage,
  pageSize,
  pageSizeOptions,
  onPageChange,
  onPageSizeChange,
  itemLabel = 'items',
}) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems === 0 || (totalPages <= 1 && (!pageSizeOptions || totalItems <= pageSizeOptions[0]))) {
    return null;
  }

  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIdx = (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, safePage * pageSize);
  const pageButtons = buildPageRange(safePage, totalPages);

  return (
    <div className="pagination-bar">
      <div className="brand-sub">
        Showing <strong>{startIdx}</strong>–<strong>{endIdx}</strong> of{' '}
        <strong>{totalItems}</strong> {itemLabel}
      </div>

      <div className="pagination-controls">
        {pageSizeOptions && onPageSizeChange && (
          <select
            aria-label="Items per page"
            value={pageSize}
            onChange={(e) => {
              onPageSizeChange(Number(e.target.value));
              onPageChange(1);
            }}
          >
            {pageSizeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt} / page
              </option>
            ))}
          </select>
        )}

        <button
          type="button"
          className="btn-with-icon"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
        >
          <IconChevronLeft size={13} />
          <span>Prev</span>
        </button>

        {pageButtons.map((entry, idx) =>
          entry === 'ellipsis' ? (
            <span key={`e-${idx}`} className="pagination-ellipsis">
              …
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              className={entry === safePage ? 'btn-primary' : ''}
              onClick={() => onPageChange(entry)}
            >
              {entry}
            </button>
          ),
        )}

        <button
          type="button"
          className="btn-with-icon"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
        >
          <span>Next</span>
          <IconChevronRight size={13} />
        </button>
      </div>
    </div>
  );
};
