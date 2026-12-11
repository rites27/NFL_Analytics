import React from "react";
import { MetricTooltip } from "./MetricTooltip";

export function ChartCard({ title, subtitle, unit, tooltip, takeaway, children }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center text-base font-semibold text-slate-900">
            <span>{title}</span>
            {tooltip && <MetricTooltip label={title} text={tooltip} />}
          </h3>
          {subtitle && (
            <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
          )}
        </div>
        {unit && (
          <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
            Unit: {unit}
          </span>
        )}
      </div>
      <div className="w-full">{children}</div>
      {takeaway && (
        <p className="mt-3 border-t border-slate-100 pt-2.5 text-xs leading-relaxed text-slate-600">
          <strong className="text-slate-700">Takeaway:</strong> {takeaway}
        </p>
      )}
    </section>
  );
}
