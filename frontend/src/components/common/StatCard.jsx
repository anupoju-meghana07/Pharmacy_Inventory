import React from 'react';

export default function StatCard({
  title,
  value,
  subtext,
  icon: Icon,
  variant = 'emerald',
  badgeText,
  onClick,
}) {
  const colorMap = {
    emerald: {
      bg: 'bg-emerald-50 text-emerald-600',
      border: 'border-slate-200/90',
      badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
    blue: {
      bg: 'bg-blue-50 text-blue-600',
      border: 'border-slate-200/90',
      badge: 'bg-blue-50 text-blue-700 border-blue-200',
    },
    amber: {
      bg: 'bg-amber-50 text-amber-600',
      border: 'border-slate-200/90',
      badge: 'bg-amber-50 text-amber-700 border-amber-200',
    },
    rose: {
      bg: 'bg-rose-50 text-rose-600',
      border: 'border-slate-200/90',
      badge: 'bg-rose-50 text-rose-700 border-rose-200',
    },
    purple: {
      bg: 'bg-purple-50 text-purple-600',
      border: 'border-slate-200/90',
      badge: 'bg-purple-50 text-purple-700 border-purple-200',
    },
  };

  const scheme = colorMap[variant] || colorMap.emerald;

  return (
    <div
      onClick={onClick}
      className={`bg-white rounded-2xl border ${scheme.border} p-5 shadow-sm hover:shadow-md transition-all ${
        onClick ? 'cursor-pointer hover:border-slate-300' : ''
      }`}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          {title}
        </span>
        {Icon && (
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${scheme.bg}`}>
            <Icon className="w-5 h-5" />
          </div>
        )}
      </div>
      <div className="mt-3 flex items-baseline justify-between">
        <div className="text-2xl font-bold tracking-tight text-slate-900">{value}</div>
        {badgeText && (
          <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${scheme.badge}`}>
            {badgeText}
          </span>
        )}
      </div>
      {subtext && <p className="mt-1.5 text-xs text-slate-500 font-medium">{subtext}</p>}
    </div>
  );
}
