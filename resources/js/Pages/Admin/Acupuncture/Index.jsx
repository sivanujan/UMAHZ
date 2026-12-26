import React, { useEffect, useRef, useState } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import AdminLayout from '@/Layouts/AdminLayout';
import { Compass, Search, Eye, X, AlertTriangle, ShieldAlert, Ban, Volume2, Pause } from 'lucide-react';

const STATUS_STYLES = {
    approved: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    pending: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    needs_correction: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
};

export default function AdminAcupunctureIndex({
    points,
    meridians = [],
    stats = {},
    filters = {},
}) {
    const [search, setSearch] = useState(filters.search || '');
    const [reviewStatus, setReviewStatus] = useState(filters.review_status || 'all');
    const [meridian, setMeridian] = useState(filters.meridian || 'all');
    const [previewPoint, setPreviewPoint] = useState(null);
    const [playingCode, setPlayingCode] = useState(null);
    const adminAudioRef = useRef(null);

    useEffect(() => {
        return () => {
            if (adminAudioRef.current) {
                adminAudioRef.current.pause();
                adminAudioRef.current.removeAttribute('src');
            }
        };
    }, []);

    const handleToggleVoice = (point) => {
        const el = adminAudioRef.current;
        if (!el || !point.audio_url) return;

        if (playingCode === point.code) {
            el.pause();
            setPlayingCode(null);
            return;
        }

        el.pause();
        el.src = point.audio_url;
        el.currentTime = 0;
        el.play()
            .then(() => setPlayingCode(point.code))
            .catch(() => setPlayingCode(null));
    };

    const applyFilters = (overrides = {}) => {
        const params = {};
        const nextSearch = overrides.search !== undefined ? overrides.search : search;
        const nextStatus = overrides.review_status !== undefined ? overrides.review_status : reviewStatus;
        const nextMeridian = overrides.meridian !== undefined ? overrides.meridian : meridian;

        if (nextSearch.trim()) params.search = nextSearch.trim();
        if (nextStatus !== 'all') params.review_status = nextStatus;
        if (nextMeridian !== 'all') params.meridian = nextMeridian;

        router.get('/admin/acupuncture', params, {
            preserveState: true,
            replace: true,
        });
    };

    const handleTogglePublish = (point) => {
        if (point.review_status === 'needs_correction') return;
        router.post(
            `/admin/acupuncture/${point.id}/toggle-publish`,
            { is_published: !point.is_published },
            { preserveScroll: true }
        );
    };

    return (
        <AdminLayout title="Acupuncture Points">
            <Head title="Admin — Acupuncture Points" />

            <div className="p-6 space-y-6 text-slate-100">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2.5">
                            <Compass className="w-5 h-5 text-violet-400" />
                            <h1 className="text-xl font-bold text-white">Acupuncture Point Review</h1>
                        </div>
                        <p className="text-sm text-slate-400 mt-1">
                            Review, preview, and publish acupuncture points. Points marked needs_correction cannot be published.
                        </p>
                    </div>
                </div>

                {/* Stats */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <div className="rounded-xl bg-slate-900 border border-slate-800 p-3.5">
                        <div className="text-xs text-slate-400">Total Points</div>
                        <div className="text-xl font-bold text-white mt-1">{stats.total ?? 0}</div>
                    </div>
                    <div className="rounded-xl bg-slate-900 border border-slate-800 p-3.5">
                        <div className="text-xs text-slate-400">Published</div>
                        <div className="text-xl font-bold text-violet-400 mt-1">{stats.published ?? 0}</div>
                    </div>
                    <div className="rounded-xl bg-slate-900 border border-slate-800 p-3.5">
                        <div className="text-xs text-slate-400">Approved</div>
                        <div className="text-xl font-bold text-emerald-400 mt-1">{stats.approved ?? 0}</div>
                    </div>
                    <div className="rounded-xl bg-slate-900 border border-slate-800 p-3.5">
                        <div className="text-xs text-slate-400">Pending</div>
                        <div className="text-xl font-bold text-amber-400 mt-1">{stats.pending ?? 0}</div>
                    </div>
                    <div className="rounded-xl bg-slate-900 border border-slate-800 p-3.5">
                        <div className="text-xs text-slate-400">Needs Correction</div>
                        <div className="text-xl font-bold text-rose-400 mt-1">{stats.needs_correction ?? 0}</div>
                    </div>
                </div>

                {/* Filters */}
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        applyFilters();
                    }}
                    className="flex flex-col sm:flex-row gap-3 bg-slate-900 border border-slate-800 rounded-xl p-4"
                >
                    <div className="relative flex-1">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="search"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search by code, pinyin, English, or Chinese name..."
                            className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                        />
                    </div>

                    <select
                        value={meridian}
                        onChange={(e) => {
                            setMeridian(e.target.value);
                            applyFilters({ meridian: e.target.value });
                        }}
                        className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
                    >
                        <option value="all">All Meridians</option>
                        {meridians.map((m) => (
                            <option key={m.code} value={m.code}>
                                {m.code} — {m.name}
                            </option>
                        ))}
                    </select>

                    <select
                        value={reviewStatus}
                        onChange={(e) => {
                            setReviewStatus(e.target.value);
                            applyFilters({ review_status: e.target.value });
                        }}
                        className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
                    >
                        <option value="all">All Statuses</option>
                        <option value="approved">approved</option>
                        <option value="pending">pending</option>
                        <option value="needs_correction">needs_correction</option>
                    </select>

                    <button
                        type="submit"
                        className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-sm font-semibold text-white"
                    >
                        Filter
                    </button>
                </form>

                {/* Table */}
                <audio
                    ref={adminAudioRef}
                    preload="none"
                    onEnded={() => setPlayingCode(null)}
                    onError={() => setPlayingCode(null)}
                />
                <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b border-slate-800 text-xs uppercase text-slate-400 bg-slate-950/60">
                            <tr>
                                <th className="px-4 py-3">Code</th>
                                <th className="px-4 py-3">Name</th>
                                <th className="px-4 py-3">Review Status</th>
                                <th className="px-4 py-3">Voice</th>
                                <th className="px-4 py-3">Review Note</th>
                                <th className="px-4 py-3 text-right">Publish</th>
                                <th className="px-4 py-3 text-right">Preview</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800">
                            {points.data.map((p) => {
                                const blocked = p.review_status === 'needs_correction';
                                return (
                                    <tr key={p.id} className="hover:bg-slate-800/40">
                                        <td className="px-4 py-3 font-mono font-semibold text-violet-300 whitespace-nowrap">
                                            {p.code}
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="font-medium text-white">
                                                {p.pinyin} <span className="text-slate-400 font-normal">({p.chinese})</span>
                                            </div>
                                            <div className="text-xs text-slate-400">{p.english}</div>
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            <span
                                                className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                                                    STATUS_STYLES[p.review_status] || 'bg-slate-800 text-slate-300 border-slate-700'
                                                }`}
                                            >
                                                {p.review_status}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            <div className="flex items-center gap-2">
                                                <span
                                                    className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium border ${
                                                        p.voice_status === 'Yes'
                                                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                                            : p.voice_status === 'Text changed'
                                                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                                            : 'bg-slate-800 text-slate-400 border-slate-700'
                                                    }`}
                                                >
                                                    {p.voice_status || 'No'}
                                                </span>
                                                {p.audio_url && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleToggleVoice(p)}
                                                        aria-label={playingCode === p.code ? `Pause ${p.code} voice` : `Play ${p.code} voice`}
                                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-xs text-violet-300"
                                                    >
                                                        {playingCode === p.code ? (
                                                            <Pause className="w-3 h-3" />
                                                        ) : (
                                                            <Volume2 className="w-3 h-3" />
                                                        )}
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-xs text-slate-300 max-w-md">
                                            {p.review_note || <span className="text-slate-600">—</span>}
                                        </td>
                                        <td className="px-4 py-3 text-right whitespace-nowrap">
                                            <button
                                                type="button"
                                                role="switch"
                                                aria-checked={p.is_published}
                                                disabled={blocked}
                                                onClick={() => handleTogglePublish(p)}
                                                title={
                                                    blocked
                                                        ? 'Cannot publish a needs_correction point'
                                                        : p.is_published
                                                        ? 'Click to unpublish'
                                                        : 'Click to publish'
                                                }
                                                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-violet-500 ${
                                                    blocked
                                                        ? 'bg-slate-800 opacity-40 cursor-not-allowed'
                                                        : p.is_published
                                                        ? 'bg-violet-600'
                                                        : 'bg-slate-700'
                                                }`}
                                            >
                                                <span
                                                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                                        p.is_published ? 'translate-x-6' : 'translate-x-1'
                                                    }`}
                                                />
                                            </button>
                                        </td>
                                        <td className="px-4 py-3 text-right whitespace-nowrap">
                                            <button
                                                type="button"
                                                onClick={() => setPreviewPoint(p)}
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                                            >
                                                <Eye className="w-3.5 h-3.5" />
                                                Preview
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                {points.links && points.links.length > 3 && (
                    <div className="flex flex-wrap gap-1.5 justify-end">
                        {points.links.map((link, idx) =>
                            link.url ? (
                                <Link
                                    key={idx}
                                    href={link.url}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                                        link.active
                                            ? 'bg-violet-600 text-white'
                                            : 'bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800'
                                    }`}
                                    dangerouslySetInnerHTML={{ __html: link.label }}
                                />
                            ) : (
                                <span
                                    key={idx}
                                    className="px-3 py-1.5 rounded-lg text-xs text-slate-600"
                                    dangerouslySetInnerHTML={{ __html: link.label }}
                                />
                            )
                        )}
                    </div>
                )}
            </div>

            {/* Admin Preview Modal */}
            {previewPoint && (
                <div
                    role="dialog"
                    aria-modal="true"
                    onClick={() => setPreviewPoint(null)}
                    className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="max-w-3xl w-full max-h-[90vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-700 p-6 space-y-4 text-slate-100"
                    >
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <div className="flex items-center gap-2">
                                    <span className="px-2.5 py-0.5 rounded-lg bg-violet-600 text-white text-xs font-bold">
                                        {previewPoint.code}
                                    </span>
                                    <h2 className="text-lg font-bold text-white">
                                        {previewPoint.pinyin} ({previewPoint.chinese}) — {previewPoint.english}
                                    </h2>
                                </div>
                                {previewPoint.point_type && (
                                    <p className="text-xs text-violet-300 mt-1">{previewPoint.point_type}</p>
                                )}
                            </div>
                            <button
                                type="button"
                                onClick={() => setPreviewPoint(null)}
                                aria-label="Close preview"
                                className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {previewPoint.poster_url && (
                            <img
                                src={previewPoint.poster_url}
                                alt={`${previewPoint.code} ${previewPoint.pinyin} point location`}
                                className="w-full max-h-80 object-contain rounded-xl bg-slate-950"
                            />
                        )}

                        <div className="flex flex-wrap gap-2">
                            {previewPoint.high_risk && (
                                <span className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold bg-red-500/20 text-red-300">
                                    <ShieldAlert className="w-3.5 h-3.5" /> High Risk
                                </span>
                            )}
                            {previewPoint.pregnancy_caution && (
                                <span className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold bg-orange-500/20 text-orange-300">
                                    <AlertTriangle className="w-3.5 h-3.5" /> Pregnancy Caution
                                </span>
                            )}
                            {previewPoint.do_not_needle && (
                                <span className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold bg-rose-500/20 text-rose-300">
                                    <Ban className="w-3.5 h-3.5" /> Do not needle
                                </span>
                            )}
                        </div>

                        <div className="space-y-2 text-sm">
                            <p><strong className="text-slate-400">Location:</strong> {previewPoint.location}</p>
                            {previewPoint.how_to_find && (
                                <p><strong className="text-slate-400">How to find:</strong> {previewPoint.how_to_find}</p>
                            )}
                            <p><strong className="text-slate-400">Needle depth:</strong> {previewPoint.needle_depth || 'N/A'} | <strong className="text-slate-400">Angle:</strong> {previewPoint.needle_angle || 'N/A'}</p>
                            {Array.isArray(previewPoint.functions) && previewPoint.functions.length > 0 && (
                                <div>
                                    <strong className="text-slate-400">Functions:</strong>
                                    <ul className="list-disc list-inside mt-1 space-y-0.5 text-slate-200">
                                        {previewPoint.functions.map((fn, idx) => (
                                            <li key={idx}>{fn}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            {Array.isArray(previewPoint.uses) && previewPoint.uses.length > 0 && (
                                <div>
                                    <strong className="text-slate-400">Indications:</strong>
                                    <ul className="list-disc list-inside mt-1 space-y-0.5 text-slate-200">
                                        {previewPoint.uses.map((u, idx) => (
                                            <li key={idx}>{u}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            {previewPoint.cautions && (
                                <p><strong className="text-amber-300">Cautions:</strong> {previewPoint.cautions}</p>
                            )}
                            {previewPoint.review_note && (
                                <p><strong className="text-rose-300">Review note:</strong> {previewPoint.review_note}</p>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </AdminLayout>
    );
}
