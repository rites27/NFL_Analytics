import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { EmptyState } from "./StateViews";

export function DataTable({
  columns,
  rows,
  rowKey,
  emptyTitle = "No records found",
  emptyDescription = "Try changing your active filters.",
  page,
  totalPages,
  onPageChange,
  defaultPageSize = 10,
}) {
  const [clientPage, setClientPage] = useState(1);

  useEffect(() => {
    setClientPage(1);
  }, [rows]);

  if (!rows || rows.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  const isServerPaginated = Boolean(onPageChange);
  const effectiveTotalPages = isServerPaginated
    ? totalPages || 1
    : Math.max(1, Math.ceil(rows.length / defaultPageSize));
  const effectivePage = isServerPaginated
    ? page || 1
    : Math.min(clientPage, effectiveTotalPages);

  const visibleRows = isServerPaginated
    ? rows
    : rows.slice(
        (effectivePage - 1) * defaultPageSize,
        effectivePage * defaultPageSize
      );

  const handlePageChange = (nextPage) => {
    if (isServerPaginated) {
      onPageChange(nextPage);
    } else {
      setClientPage(nextPage);
    }
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
      {columns.length > 4 && (
        <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-1.5 text-[11px] text-slate-500 sm:hidden">
          Swipe horizontally to view all columns
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50">
            <tr>
              {columns.map((col, colIdx) => (
                <th
                  key={col.key}
                  scope="col"
                  className={`px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-600 ${
                    col.align === "right" ? "text-right" : "text-left"
                  } ${
                    colIdx === 0
                      ? "sticky left-0 z-10 bg-slate-50 shadow-[2px_0_4px_-2px_rgba(15,23,42,0.06)]"
                      : ""
                  }`}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {visibleRows.map((row, idx) => (
              <tr
                key={rowKey ? rowKey(row, idx) : idx}
                className="group transition hover:bg-slate-50/80"
              >
                {columns.map((col, colIdx) => (
                  <td
                    key={col.key}
                    className={`whitespace-nowrap px-4 py-3 text-slate-800 ${
                      col.align === "right" ? "text-right" : "text-left"
                    } ${
                      colIdx === 0
                        ? "sticky left-0 z-10 bg-white group-hover:bg-slate-50 shadow-[2px_0_4px_-2px_rgba(15,23,42,0.06)]"
                        : ""
                    }`}
                  >
                    {col.render ? col.render(row) : row[col.key] ?? "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {effectiveTotalPages > 1 && (
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
          <span>
            Page {effectivePage} of {effectiveTotalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={effectivePage <= 1}
              onClick={() => handlePageChange(effectivePage - 1)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-40 hover:bg-slate-100"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Previous
            </button>
            <button
              type="button"
              disabled={effectivePage >= effectiveTotalPages}
              onClick={() => handlePageChange(effectivePage + 1)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-40 hover:bg-slate-100"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
