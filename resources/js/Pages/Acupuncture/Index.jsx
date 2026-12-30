import React, { useEffect, useRef, useState } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import {
    Compass,
    Search,
    AlertTriangle,
    ShieldAlert,
    Ban,
    ChevronRight,
    X,
    Info,
} from 'lucide-react';

const NON_MERIDIAN_CODES = new Set(['EX', 'REN', 'DU']);

const formatGroupTitle = (m) => (NON_MERIDIAN_CODES.has(m.code) ? m.name : `${m.name} Meridian`);

export default function AcupunctureIndex({
    meridians = [],
    points = [],
    hasActiveFilters = false,
    totalPublishedPoints = 0,
    filters = {},
}) {
    const [search, setSearch] = useState(filters.search || '');
    const [meridian, setMeridian] = useState(filters.meridian || 'all');
    const [pregnancyCaution, setPregnancyCaution] = useState(Boolean(filters.pregnancy_caution));
    const [highRisk, setHighRisk] = useState(Boolean(filters.high_risk));
    const searchTimeoutRef = useRef(null);

    useEffect(() => {
        return () => {
            if (searchTimeoutRef.current) {
                clearTimeout(searchTimeoutRef.current);
            }
        };
    }, []);

    const applyFilters = (overrides = {}) => {
        const next = {
            search: overrides.search !== undefined ? overrides.search : search,
            meridian: overrides.meridian !== undefined ? overrides.meridian : meridian,
            pregnancy_caution: overrides.pregnancy_caution !== undefined ? overrides.pregnancy_caution : pregnancyCaution,
            high_risk: overrides.high_risk !== undefined ? overrides.high_risk : highRisk,
        };

        const params = {};
        if (next.search.trim()) params.search = next.search.trim();
        if (next.meridian && next.meridian !== 'all') params.meridian = next.meridian;
        if (next.pregnancy_caution) params.pregnancy_caution = 1;
        if (next.high_risk) params.high_risk = 1;

        router.get('/app/acupuncture', params, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const handleSearchChange = (e) => {
        const nextSearch = e.target.value;
        setSearch(nextSearch);

        if (searchTimeoutRef.current) {
            clearTimeout(searchTimeoutRef.current);
        }

        searchTimeoutRef.current = setTimeout(() => {
            applyFilters({ search: nextSearch });
        }, 300);
    };

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        if (searchTimeoutRef.current) {
            clearTimeout(searchTimeoutRef.current);
        }
        applyFilters();
    };

    const clearFilters = () => {
        if (searchTimeoutRef.current) {
            clearTimeout(searchTimeoutRef.current);
        }
        setSearch('');
        setMeridian('all');
        setPregnancyCaution(false);
        setHighRisk(false);
        router.get('/app/acupuncture', {}, { preserveState: true, preserveScroll: true, replace: true });
    };

    return (
        <AuthenticatedLayout>
            <Head title="Acupuncture Point Library" />

            <div className="py-6 space-y-6">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2.5">
                            <div className="p-2 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400">
                                <Compass className="w-5 h-5" />
                            </div>
                            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                                Acupuncture Point Library
                            </h1>
                        </div>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                            {totalPublishedPoints} published points across {meridians.length} {meridians.length === 1 ? 'group' : 'groups'}.
                        </p>
                    </div>
                </div>

                {/* Disclaimer Banner */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-700/70 bg-slate-50/80 dark:bg-slate-900/60 px-4 py-3 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                    <Info className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
                    <span>For trained, licensed practitioners only. Traditional uses are not medical claims.</span>
                </div>

                {/* Search & Filters */}
                <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 backdrop-blur p-4 space-y-3">
                    <form onSubmit={handleSearchSubmit} className="flex flex-col md:flex-row gap-3">
                        <div className="relative flex-1">
                            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type="search"
                                value={search}
                                onChange={handleSearchChange}
                                placeholder="Search by code, pinyin, English, Chinese, function, or indication (e.g. Yintang, GB20, SJ5, headache)..."
                                aria-label="Search acupuncture points"
                                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                            />
                        </div>

                        <select
                            value={meridian}
                            onChange={(e) => {
                                setMeridian(e.target.value);
                                applyFilters({ meridian: e.target.value });
                            }}
                            aria-label="Filter by meridian"
                            className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                        >
                            <option value="all">All Meridians &amp; Extra Points</option>
                            {meridians.map((m) => (
                                <option key={m.code} value={m.code}>
                                    {m.code} — {m.name} ({m.published_points_count})
                                </option>
                            ))}
                        </select>

                        <button
                            type="submit"
                            className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-purple-500"
                        >
                            Search
                        </button>
                    </form>

                    <div className="flex flex-wrap items-center gap-2.5">
                        <button
                            type="button"
                            onClick={() => {
                                const next = !pregnancyCaution;
                                setPregnancyCaution(next);
                                applyFilters({ pregnancy_caution: next });
                            }}
                            aria-pressed={pregnancyCaution}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors focus:outline-none focus:ring-2 focus:ring-orange-500 ${
                                pregnancyCaution
                                    ? 'bg-orange-500/15 border-orange-500 text-orange-700 dark:text-orange-300'
                                    : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                        >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Avoid or take care in pregnancy
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                const next = !highRisk;
                                setHighRisk(next);
                                applyFilters({ high_risk: next });
                            }}
                            aria-pressed={highRisk}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors focus:outline-none focus:ring-2 focus:ring-red-500 ${
                                highRisk
                                    ? 'bg-red-500/15 border-red-500 text-red-700 dark:text-red-300'
                                    : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                        >
                            <ShieldAlert className="w-3.5 h-3.5" />
                            High risk
                        </button>

                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={clearFilters}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                            >
                                <X className="w-3.5 h-3.5" />
                                Clear filters
                            </button>
                        )}
                    </div>
                </div>

                {/* Filtered Points Results */}
                {hasActiveFilters && (
                    <section aria-label="Matching acupuncture points" className="space-y-3">
                        <div className="flex items-center justify-between">
                            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                                Matching Points ({points.length})
                            </h2>
                        </div>

                        {points.length === 0 ? (
                            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                                No published points match your current search or filters.
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                {points.map((p) => (
                                    <Link
                                        key={p.id}
                                        href={`/app/acupuncture/points/${p.slug}`}
                                        className="group rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80 p-4 flex gap-3.5 hover:border-purple-400 dark:hover:border-purple-500 transition-all focus:outline-none focus:ring-2 focus:ring-purple-500"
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
                                                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-purple-500/10 text-purple-700 dark:text-purple-300">
                                                    {p.code}
                                                </span>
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
                                                        High Risk
                                                    </span>
                                                )}
                                                {p.pregnancy_caution && (
                                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-orange-500/15 text-orange-700 dark:text-orange-300">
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
                        )}
                    </section>
                )}

                {/* Meridian Cards */}
                <section aria-label="Acupuncture meridians" className="space-y-3">
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                        Meridians
                    </h2>

                    {meridians.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                            No published acupuncture meridians are available yet.
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {meridians.map((m) => (
                                <Link
                                    key={m.id}
                                    href={`/app/acupuncture/meridians/${m.slug}`}
                                    className="group rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80 p-5 flex flex-col justify-between gap-4 hover:border-purple-400 dark:hover:border-purple-500 transition-all focus:outline-none focus:ring-2 focus:ring-purple-500"
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <span className="px-2.5 py-0.5 rounded-lg text-xs font-bold bg-purple-600 text-white">
                                                    {m.code}
                                                </span>
                                                <span className="text-sm text-slate-500 dark:text-slate-400">
                                                    {m.chinese_name}
                                                </span>
                                            </div>
                                            <h3 className="mt-2 text-lg font-bold text-slate-900 dark:text-white group-hover:text-purple-600 dark:group-hover:text-purple-400">
                                                {formatGroupTitle(m)}
                                            </h3>
                                            {m.channel && (
                                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                                    {m.channel}
                                                </p>
                                            )}
                                        </div>
                                        <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-purple-500 shrink-0 mt-1" />
                                    </div>

                                    {m.show_chart && m.chart_url && (
                                        <div className="rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800/70 aspect-[16/9]">
                                            <img
                                                src={m.chart_url}
                                                alt={`${m.name} (${m.code}) meridian chart`}
                                                loading="lazy"
                                                className="w-full h-full object-cover"
                                            />
                                        </div>
                                    )}

                                    <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                                        <span className="font-semibold text-purple-600 dark:text-purple-400">
                                            {m.published_points_count} {m.published_points_count === 1 ? 'point' : 'points'}
                                        </span>
                                        <span className="text-slate-500 dark:text-slate-400">
                                            {NON_MERIDIAN_CODES.has(m.code) ? 'View points' : 'View meridian'}
                                        </span>
                                    </div>
                                </Link>
                            ))}
                        </div>
                    )}
                </section>
            </div>
        </AuthenticatedLayout>
    );
}
