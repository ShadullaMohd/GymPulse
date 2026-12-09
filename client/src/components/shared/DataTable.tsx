import type React from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react';
import type { PaginationMeta } from '@fitledger/shared';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { TableSkeleton } from '@/components/shared/LoadingSkeleton';
import { cn } from '@/lib/utils';

export interface DataColumn<T> {
  key: string;
  header: string;
  sortField?: string;
  className?: string;
  render: (row: T) => React.ReactNode;
}

interface DataTableProps<T> {
  rows: T[];
  columns: DataColumn<T>[];
  keyExtractor: (row: T) => string;
  isLoading?: boolean;
  emptyState?: React.ReactNode;
  meta?: PaginationMeta;
  onPageChange?: (page: number) => void;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  onSortChange?: (field: string) => void;
  onRowClick?: (row: T) => void;
  renderMobileCard: (row: T) => React.ReactNode;
}

export function DataTable<T>({
  rows,
  columns,
  keyExtractor,
  isLoading,
  emptyState,
  meta,
  onPageChange,
  sortBy,
  sortOrder,
  onSortChange,
  onRowClick,
  renderMobileCard,
}: DataTableProps<T>) {
  if (isLoading) {
    return <TableSkeleton rows={6} />;
  }

  if (rows.length === 0 && emptyState) {
    return <>{emptyState}</>;
  }

  return (
    <div className="space-y-3">
      {/* Mobile Card List (320px - 767px) */}
      <div className="space-y-3 md:hidden">
        {rows.map((row) => (
          <div key={keyExtractor(row)}>{renderMobileCard(row)}</div>
        ))}
      </div>

      {/* Tablet & Desktop Data Table (768px+) */}
      <Card className="hidden md:block overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-surface-subtle">
                {columns.map((col) => {
                  const isSorted = col.sortField && sortBy === col.sortField;
                  return (
                    <th
                      key={col.key}
                      className={cn(
                        'px-4 py-3 text-xs font-medium uppercase tracking-wider text-ink-muted whitespace-nowrap',
                        col.className,
                      )}
                    >
                      {col.sortField && onSortChange ? (
                        <button
                          type="button"
                          onClick={() => onSortChange(col.sortField!)}
                          className="inline-flex items-center gap-1 hover:text-ink cursor-pointer"
                        >
                          <span>{col.header}</span>
                          {isSorted ? (
                            sortOrder === 'asc' ? (
                              <ArrowUp className="h-3.5 w-3.5 text-brand dark:text-brand-soft-fg" />
                            ) : (
                              <ArrowDown className="h-3.5 w-3.5 text-brand dark:text-brand-soft-fg" />
                            )
                          ) : null}
                        </button>
                      ) : (
                        col.header
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-line-subtle">
              {rows.map((row) => (
                <tr
                  key={keyExtractor(row)}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={cn(
                    'transition-colors hover:bg-surface-hover',
                    onRowClick && 'cursor-pointer',
                  )}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={cn('px-4 py-3.5 align-middle text-ink', col.className)}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {meta && meta.totalPages > 1 && onPageChange ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between px-1 pt-1">
          <p className="text-xs text-ink-muted tabular-nums">
            Showing page {meta.page} of {meta.totalPages} ({meta.total} total)
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={meta.page <= 1}
              onClick={() => onPageChange(meta.page - 1)}
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={meta.page >= meta.totalPages}
              onClick={() => onPageChange(meta.page + 1)}
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
