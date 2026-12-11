import React from "react";
import { MetricTooltip } from "./MetricTooltip";

export function StatCard({ title, value, subtitle, icon: Icon, tooltip }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-blue-200">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center text-xs font-semibold uppercase tracking-wide text-slate-500">
            <span>{title}</span>
            {tooltip && <MetricTooltip label={title} text={tooltip} />}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            {value}
          </p>
          {subtitle && (
            <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
          )}
        </div>
        {Icon && (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
    </div>
  );
}
