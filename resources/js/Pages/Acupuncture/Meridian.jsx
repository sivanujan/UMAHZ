import React, { useEffect, useState } from 'react';
import { Head, Link } from '@inertiajs/react';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import {
    ArrowLeft,
    AlertTriangle,
    ShieldAlert,
    Ban,
    Maximize2,
    X,
    Info,
    Volume2,
    Search,
} from 'lucide-react';

const NON_MERIDIAN_CODES = new Set(['EX', 'REN', 'DU']);

export default function AcupunctureMeridian({ meridian, points = [] }) {
    const [chartExpanded, setChartExpanded] = useState(false);
    const [quickFilter, setQuickFilter] = useState('');
    const isNonMeridian = NON_MERIDIAN_CODES.has(meridian.code);
    const groupTitle = isNonMeridian ? meridian.name : `${meridian.name} Meridian`;

    const filteredPoints = quickFilter.trim()
        ? points.filter((p) => {
              const q = quickFilter.trim().toLowerCase();
              return (
                  p.code.toLowerCase().includes(q) ||
                  p.pinyin.toLowerCase().includes(q) ||
                  p.english.toLowerCase().includes(q) ||
                  (p.chinese && p.chinese.toLowerCase().includes(q))
              );
          })
        : points;

    useEffect(() => {
        if (!chartExpanded) return;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') setChartExpanded(false);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [chartExpanded]);

    return (
        <AuthenticatedLayout>
            <Head title={`${meridian.name} (${meridian.code}) — Acupuncture Points`} />

            <div className="py-6 space-y-6">
                {/* Back & Header */}
                <div className="space-y-3">
                    <Link
                        href="/app/acupuncture"
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-purple-600 dark:text-purple-400 hover:underline focus:outline-none focus:ring-2 focus:ring-purple-500 rounded"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        Back to Acupuncture Point Library
                    </Link>

                    <div className="flex flex-wrap items-center gap-3">
                        <span className="px-3 py-1 rounded-xl text-sm font-bold bg-purple-600 text-white">
                            {meridian.code}
                        </span>
                        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                            {groupTitle}
                        </h1>
                        <span className="text-lg text-slate-500 dark:text-slate-400">
                            {meridian.chinese_name}
                        </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600 dark:text-slate-400">
                        {meridian.channel && <span>{meridian.channel}</span>}
                        <span>•</span>
                        <span>{meridian.published_points_count} {meridian.published_points_count === 1 ? 'point' : 'points'}</span>
                    </div>
                </div>

                {/* Chart Image (hidden if any point on this meridian is needs_correction) */}
                {meridian.show_chart && meridian.chart_url && (
                    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80 p-4">
                        <div className="flex items-center justify-between mb-3">
                            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                                {isNonMeridian ? 'Point Chart' : 'Meridian Chart'}
                            </h2>
                            <button
                                type="button"
                                onClick={() => setChartExpanded(true)}
                                className="inline-flex items-center gap-1.5 text-xs font-medium text-purple-600 dark:text-purple-400 hover:underline focus:outline-none focus:ring-2 focus:ring-purple-500 rounded px-2 py-1"
                            >
                                <Maximize2 className="w-3.5 h-3.5" />
                                Enlarge chart
                            </button>
                        </div>
                        <button
                            type="button"
                            onClick={() => setChartExpanded(true)}
                            className="w-full rounded-xl overflow-hidden bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-purple-500"
                            aria-label={`Enlarge ${meridian.name} meridian chart`}
                        >
                            <img
                                src={meridian.chart_url}
                                alt={`${meridian.name} (${meridian.code}) meridian chart`}
                                loading="lazy"
                                className="w-full max-h-[520px] object-contain mx-auto"
                            />
                        </button>
                    </div>
                )}

                {/* Points in numeric order */}
                <section aria-label={`${meridian.name} points`} className="space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                            Points ({filteredPoints.length}{quickFilter.trim() ? ` of ${points.length}` : ''})
                        </h2>

                        {points.length > 15 && (
                            <div className="relative w-full sm:w-64">
                                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type="search"
                                    value={quickFilter}
                                    onChange={(e) => setQuickFilter(e.target.value)}
                                    placeholder={`Filter ${meridian.code} points...`}
                                    aria-label={`Filter ${meridian.name} points`}
                                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                                />
                            </div>
                        )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
                        {filteredPoints.map((p) => (
                            <Link
                                key={p.id}
                                href={`/app/acupuncture/points/${p.slug}`}
                                className="group rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80 p-3 sm:p-4 flex gap-3 sm:gap-3.5 hover:border-purple-400 dark:hover:border-purple-500 transition-all focus:outline-none focus:ring-2 focus:ring-purple-500"
                            >
                                {p.poster_url && (
                                    <img
                                        src={p.poster_url}
                                        alt={`${p.code} ${p.pinyin} point location`}
                                        loading="lazy"
                                        className="w-16 h-16 rounded-xl object-cover shrink-0 bg-slate-100 dark:bg-slate-800"
                                    />
                                )}
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-1.5">
                                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-purple-500/10 text-purple-700 dark:text-purple-300">
                                                {p.code}
                                            </span>
                                            {p.has_audio && (
                                                <span
                                                    title="Voice available"
                                                    aria-label="Voice available"
                                                    className="inline-flex items-center justify-center p-1 rounded-md bg-purple-500/10 text-purple-600 dark:text-purple-400"
                                                >
                                                    <Volume2 className="w-3 h-3" />
                                                </span>
                                            )}
                                        </div>
                                        <span className="text-xs text-slate-500 dark:text-slate-400">{p.chinese}</span>
                                    </div>
                                    <h3 className="mt-1 font-semibold text-slate-900 dark:text-white truncate group-hover:text-purple-600 dark:group-hover:text-purple-400">
                                        {p.pinyin} — {p.english}
                                    </h3>
                                    {p.point_type && (
                                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                            {p.point_type}
                                        </p>
                                    )}
                                    <div className="mt-2 flex flex-wrap gap-1.5">
                                        {p.high_risk && (
                                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-red-500/15 text-red-700 dark:text-red-300">
                                                <ShieldAlert className="w-2.5 h-2.5" />
                                                High Risk
                                            </span>
                                        )}
                                        {p.pregnancy_caution && (
                                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-orange-500/15 text-orange-700 dark:text-orange-300">
                                                <AlertTriangle className="w-2.5 h-2.5" />
                                                Pregnancy Caution
                                            </span>
                                        )}
                                        {p.do_not_needle && (
                                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-600/15 text-rose-700 dark:text-rose-300">
                                                <Ban className="w-2.5 h-2.5" />
                                                Do not needle
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </Link>
                        ))}
                    </div>
                </section>

                {/* Disclaimer */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-700/70 bg-slate-50/80 dark:bg-slate-900/60 px-4 py-3 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                    <Info className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
                    <span>For trained, licensed practitioners only. Traditional uses are not medical claims.</span>
                </div>
            </div>

            {/* Chart Lightbox Modal */}
            {chartExpanded && meridian.chart_url && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label={`${meridian.name} meridian chart enlarged`}
                    onClick={() => setChartExpanded(false)}
                    className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="relative max-w-5xl w-full bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-2xl"
                    >
                        <button
                            type="button"
                            onClick={() => setChartExpanded(false)}
                            aria-label="Close enlarged chart"
                            className="absolute top-3 right-3 p-2 rounded-full bg-slate-900/80 text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-white"
                        >
                            <X className="w-5 h-5" />
                        </button>
                        <img
                            src={meridian.chart_url}
                            alt={`${meridian.name} (${meridian.code}) meridian chart`}
                            className="w-full max-h-[85vh] object-contain rounded-xl"
                        />
                    </div>
                </div>
            )}
        </AuthenticatedLayout>
    );
}
