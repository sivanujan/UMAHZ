import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import TestVideoPlayer from '@/Components/TestVideoPlayer';
import TestGuide, { parseTestSteps } from '@/Components/ClinicalTests/TestGuide';
import {
    Activity, Search, Plus, Edit3, Trash2, CheckCircle2,
    Layers, Check, X, ChevronLeft, ChevronRight, AlertCircle, AlertTriangle,
    ShieldCheck, Building2, Video, Play, BookOpen, Lightbulb
} from 'lucide-react';

const normalizeOptions = (x) => {
    const list = Array.isArray(x)
        ? x
        : Object.entries(x ?? {}).map(([value, label]) => ({ value, label }));

    return list.map((item) => (
        item && typeof item === 'object' && 'value' in item
            ? item
            : { value: item, label: item }
    ));
};

const normalizeList = (x) => {
    if (Array.isArray(x)) return x;
    if (x && typeof x === 'object') return Object.values(x);
    return [];
};

const formatDuration = (secs) => {
    if (!Number.isFinite(secs) || secs <= 0) return '0:10';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
};

const parseProcedureSteps = (text) => {
    if (!text) return [];
    const byNumbers = text
        .split(/(?=\b\d+\.\s)/)
        .map((s) => s.replace(/^\d+\.\s*/, '').trim())
        .filter(Boolean);
    if (byNumbers.length > 1) return byNumbers;
    return text
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
};

const renderReferencesWithLinks = (text) => {
    if (!text) return null;
    const parts = text.split(/(https?:\/\/[^\s]+)/g);
    return parts.map((part, idx) =>
        /^https?:\/\//.test(part) ? (
            <a
                key={idx}
                href={part}
                target="_blank"
                rel="noopener noreferrer"
                className="text-purple-600 dark:text-purple-400 underline hover:text-purple-500"
            >
                {part}
            </a>
        ) : (
            <React.Fragment key={idx}>{part}</React.Fragment>
        )
    );
};

function TestCard({
    test,
    showVideos = false,
    canManageCustom,
    onOpen,
    onEdit,
    onDelete,
    deletingId,
    prefersReducedMotion,
    isTouchDevice,
}) {
    const cardRef = useRef(null);
    const previewVideoRef = useRef(null);
    const [hovering, setHovering] = useState(false);

    useEffect(() => {
        if (!showVideos || !test.video_url || isTouchDevice || prefersReducedMotion) return;
        const el = cardRef.current;
        if (!el || typeof IntersectionObserver === 'undefined') return;

        const observer = new IntersectionObserver(
            (entries) => {
                for (const entry of entries) {
                    if (!entry.isIntersecting && previewVideoRef.current) {
                        previewVideoRef.current.pause();
                        setHovering(false);
                    }
                }
            },
            { threshold: 0.1 }
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, [showVideos, test.video_url, isTouchDevice, prefersReducedMotion]);

    const handleMouseEnter = () => {
        if (!showVideos || !test.video_url || isTouchDevice || prefersReducedMotion) return;
        setHovering(true);
        requestAnimationFrame(() => {
            const v = previewVideoRef.current;
            if (v) {
                v.currentTime = 0;
                v.play().catch(() => {});
            }
        });
    };

    const handleMouseLeave = () => {
        if (!showVideos || !test.video_url) return;
        setHovering(false);
        const v = previewVideoRef.current;
        if (v) {
            v.pause();
            v.currentTime = 0;
        }
    };

    return (
        <article
            ref={cardRef}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            onClick={() => onOpen(test)}
            onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpen(test);
                }
            }}
            tabIndex={0}
            role="button"
            aria-label={`Open ${test.name} details`}
            className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs hover:shadow-md hover:border-purple-300 dark:hover:border-purple-700 transition cursor-pointer flex flex-col justify-between focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
        >
            <div>
                {/* 16:9 Thumbnail / Preview */}
                <div className="relative aspect-video bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    {showVideos && test.video_url ? (
                        <>
                            {test.poster_url ? (
                                <img
                                    src={test.poster_url}
                                    alt={`${test.name} demonstration thumbnail`}
                                    loading="lazy"
                                    className={`w-full h-full object-cover transition-opacity duration-200 ${
                                        hovering ? 'opacity-0' : 'opacity-100'
                                    }`}
                                />
                            ) : (
                                <div className="w-full h-full flex items-center justify-center bg-slate-900 text-slate-400">
                                    <Video className="w-10 h-10 opacity-50" />
                                </div>
                            )}

                            {hovering && !isTouchDevice && !prefersReducedMotion && (
                                <video
                                    ref={previewVideoRef}
                                    src={test.video_url}
                                    muted
                                    loop
                                    playsInline
                                    preload="none"
                                    aria-hidden="true"
                                    className="absolute inset-0 w-full h-full object-cover"
                                />
                            )}

                            {/* Centered Play Overlay */}
                            <div
                                className={`absolute inset-0 flex items-center justify-center transition-opacity duration-200 pointer-events-none ${
                                    hovering ? 'opacity-0' : 'opacity-100'
                                }`}
                            >
                                <span className="w-12 h-12 rounded-full bg-purple-600/90 group-hover:bg-purple-500 text-white flex items-center justify-center shadow-lg transition transform group-hover:scale-105">
                                    <Play className="w-5 h-5 fill-white ml-0.5" />
                                </span>
                            </div>

                            {/* Duration badge bottom-right */}
                            <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/75 text-white font-mono text-[10px] font-bold">
                                {formatDuration(test.video_duration_seconds)}
                            </span>
                        </>
                    ) : test.image_url ? (
                        <>
                            <img
                                src={test.image_url}
                                alt={test.name}
                                width={1376}
                                height={768}
                                loading="lazy"
                                className={`w-full h-full object-cover ${
                                    prefersReducedMotion ? '' : 'transition-transform duration-500 group-hover:scale-105'
                                }`}
                            />
                            <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-[#5B2EFF]/90 text-white text-[10px] font-bold inline-flex items-center gap-1 shadow-xs">
                                <BookOpen className="w-3 h-3" />
                                <span>Guide</span>
                            </span>
                        </>
                    ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800/70">
                            <Activity className="w-7 h-7 opacity-60" />
                            <span className="text-[11px] font-semibold">Picture guide coming soon</span>
                        </div>
                    )}

                    {/* Region badge top-left */}
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/65 backdrop-blur-xs text-white text-[10px] font-bold uppercase tracking-wider">
                        {test.region || test.body_region_label || test.body_region?.replace('_', ' / ') || 'Other'}
                    </span>
                </div>

                {/* Card Body */}
                <div className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug group-hover:text-purple-600 dark:group-hover:text-purple-400 transition">
                                {test.name}
                            </h3>
                            {normalizeList(test.aliases).length > 0 && (
                                <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate mt-0.5">
                                    {normalizeList(test.aliases).join(', ')}
                                </p>
                            )}
                        </div>

                        {test.is_custom && canManageCustom && (
                            <div
                                className="flex items-center gap-1 shrink-0"
                                onClick={(e) => e.stopPropagation()}
                            >
                                <button
                                    type="button"
                                    onClick={() => onEdit(test)}
                                    aria-label={`Edit ${test.name}`}
                                    className="p-1 rounded text-slate-400 hover:text-purple-600 dark:hover:text-purple-400 transition"
                                >
                                    <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                    type="button"
                                    disabled={deletingId === test.id}
                                    onClick={() => onDelete(test)}
                                    aria-label={`Delete ${test.name}`}
                                    className="p-1 rounded text-slate-400 hover:text-rose-600 transition"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        )}
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1">
                        {test.assesses || test.purpose}
                    </p>
                </div>
            </div>

            <div className="px-4 pb-3.5 pt-2 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1 min-w-0">
                    {normalizeList(test.disciplines).slice(0, 3).map((d, idx) => (
                        <span
                            key={idx}
                            className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                        >
                            {typeof d === 'object' ? (d.label || d.value) : d}
                        </span>
                    ))}
                </div>

                {test.is_custom ? (
                    <span className="shrink-0 px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 flex items-center gap-1">
                        <Building2 className="w-3 h-3" />
                        <span>Clinic Custom</span>
                    </span>
                ) : (
                    <span className="shrink-0 px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3" />
                        <span>Reviewed Library</span>
                    </span>
                )}
            </div>
        </article>
    );
}

export default function TestsIndex({
    tests = [],
    bodyRegions = [],
    disciplines = [],
    regionCounts = {},
    totalTests = null,
    libraryStats = { total: 0, with_video: 0 },
    filters = { body_region: 'all', search: '', discipline: 'all', has_video: false, test: '' },
    canManageCustom = false,
    showVideos = false,
}) {
    const { flash } = usePage().props;

    const safeDisciplines = normalizeOptions(disciplines);
    const safeBodyRegions = normalizeOptions(bodyRegions);
    const safeTests = useMemo(
        () =>
            Array.isArray(tests)
                ? tests
                : Array.isArray(tests?.data)
                    ? tests.data
                    : tests && typeof tests === 'object'
                        ? Object.values(tests)
                        : [],
        [tests]
    );

    const [searchTerm, setSearchTerm] = useState(filters.search || '');
    const [selectedRegion, setSelectedRegion] = useState(filters.body_region || filters.region || 'all');
    const [selectedDiscipline, setSelectedDiscipline] = useState(filters.discipline || 'all');
    const [hasVideoOnly, setHasVideoOnly] = useState(Boolean(filters.has_video));
    const [loading, setLoading] = useState(false);

    const [viewingTest, setViewingTest] = useState(null);
    const [guideStep, setGuideStep] = useState(0);
    const [guidePlaying, setGuidePlaying] = useState(true);
    const modalRef = useRef(null);
    const touchStartXRef = useRef(null);
    const positiveCardRef = useRef(null);
    const negativeCardRef = useRef(null);

    const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
    const [isTouchDevice, setIsTouchDevice] = useState(false);

    // Custom test create/edit modal
    const [customModalOpen, setCustomModalOpen] = useState(false);
    const [editingTest, setEditingTest] = useState(null);
    const [formData, setFormData] = useState({
        name: '',
        body_region: 'shoulder',
        aliases: '',
        purpose: '',
        procedure: '',
        positive_finding: '',
        interpretation_notes: '',
        disciplines: ['physio'],
        references: '',
    });
    const [saving, setSaving] = useState(false);
    const [deletingId, setDeletingId] = useState(null);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
        setPrefersReducedMotion(mq.matches);
        const onChange = (e) => setPrefersReducedMotion(e.matches);
        mq.addEventListener?.('change', onChange);

        const touchMq = window.matchMedia('(pointer: coarse)');
        setIsTouchDevice(touchMq.matches || 'ontouchstart' in window);

        return () => mq.removeEventListener?.('change', onChange);
    }, []);

    // Track Inertia loading for skeleton cards
    useEffect(() => {
        const removeStart = router.on('start', (e) => {
            if (e.detail.visit.url.pathname === '/app/tests') {
                setLoading(true);
            }
        });
        const removeFinish = router.on('finish', () => setLoading(false));
        return () => {
            removeStart();
            removeFinish();
        };
    }, []);

    // Open test from ?test={slug} deep link on mount
    useEffect(() => {
        if (filters?.test && safeTests.length > 0) {
            const match = safeTests.find((t) => t.slug === filters.test);
            if (match) setViewingTest(match);
        }
    }, [filters?.test]);

    const openTestModal = useCallback((test) => {
        setViewingTest(test);
        setGuideStep(0);
        setGuidePlaying(!prefersReducedMotion);
        if (typeof window !== 'undefined' && test?.slug) {
            const url = new URL(window.location.href);
            url.searchParams.set('test', test.slug);
            window.history.pushState({ testSlug: test.slug }, '', url.toString());
        }
    }, [prefersReducedMotion]);

    const closeTestModal = useCallback((fromPopState = false) => {
        setGuidePlaying(false);
        setViewingTest(null);
        if (!fromPopState && typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            if (url.searchParams.has('test')) {
                url.searchParams.delete('test');
                window.history.pushState({}, '', url.toString());
            }
        }
    }, []);

    const viewingSteps = useMemo(() => parseTestSteps(viewingTest), [viewingTest]);
    const hasPositiveFinding = Boolean(String(viewingTest?.positive_finding || viewingTest?.positive || '').trim());
    const hasNegativeFinding = Boolean(String(viewingTest?.negative_finding || viewingTest?.negative || '').trim());
    const positiveSlideIndex = hasPositiveFinding ? viewingSteps.length : -1;
    const negativeSlideIndex = hasNegativeFinding
        ? viewingSteps.length + (hasPositiveFinding ? 1 : 0)
        : -1;
    const isPositiveActive = positiveSlideIndex !== -1 && guideStep === positiveSlideIndex;
    const isNegativeActive = negativeSlideIndex !== -1 && guideStep === negativeSlideIndex;

    useEffect(() => {
        if (!viewingTest) return;
        if (isPositiveActive && positiveCardRef.current) {
            positiveCardRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        } else if (isNegativeActive && negativeCardRef.current) {
            negativeCardRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }, [viewingTest, isPositiveActive, isNegativeActive]);

    // Handle browser Back button to close modal
    useEffect(() => {
        const onPopState = () => {
            const url = new URL(window.location.href);
            const slug = url.searchParams.get('test');
            if (!slug) {
                setViewingTest(null);
            } else {
                const match = safeTests.find((t) => t.slug === slug);
                setViewingTest(match || null);
            }
        };
        window.addEventListener('popstate', onPopState);
        return () => window.removeEventListener('popstate', onPopState);
    }, [safeTests]);

    const currentIndex = viewingTest ? safeTests.findIndex((t) => t.id === viewingTest.id) : -1;

    const goToPrevTest = useCallback(() => {
        if (currentIndex > 0) {
            openTestModal(safeTests[currentIndex - 1]);
        }
    }, [currentIndex, safeTests, openTestModal]);

    const goToNextTest = useCallback(() => {
        if (currentIndex >= 0 && currentIndex < safeTests.length - 1) {
            openTestModal(safeTests[currentIndex + 1]);
        }
    }, [currentIndex, safeTests, openTestModal]);

    // Focus trap + Esc close inside theater modal
    useEffect(() => {
        if (!viewingTest) return;
        const prevFocus = document.activeElement;
        const container = modalRef.current;

        requestAnimationFrame(() => {
            const firstFocusable = container?.querySelector(
                'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
            );
            firstFocusable?.focus();
        });

        const onKeyDown = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                closeTestModal();
                return;
            }
            if (e.key === 'Tab' && container) {
                const focusables = Array.from(
                    container.querySelectorAll(
                        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
                    )
                );
                if (focusables.length === 0) return;
                const first = focusables[0];
                const last = focusables[focusables.length - 1];
                if (e.shiftKey && document.activeElement === first) {
                    e.preventDefault();
                    last.focus();
                } else if (!e.shiftKey && document.activeElement === last) {
                    e.preventDefault();
                    first.focus();
                }
            }
        };

        window.addEventListener('keydown', onKeyDown);
        return () => {
            window.removeEventListener('keydown', onKeyDown);
            prevFocus?.focus?.();
        };
    }, [viewingTest, closeTestModal]);

    const applyFilters = (region, discipline, search, hasVideo) => {
        router.get(
            '/app/tests',
            {
                body_region: region !== undefined ? region : selectedRegion,
                discipline: discipline !== undefined ? discipline : selectedDiscipline,
                search: search !== undefined ? search : searchTerm,
                has_video: (hasVideo !== undefined ? hasVideo : hasVideoOnly) ? 1 : undefined,
            },
            {
                preserveState: true,
                replace: true,
            }
        );
    };

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        applyFilters(selectedRegion, selectedDiscipline, searchTerm, hasVideoOnly);
    };

    const handleRegionSelect = (reg) => {
        setSelectedRegion(reg);
        applyFilters(reg, selectedDiscipline, searchTerm, hasVideoOnly);
    };

    const handleDisciplineSelect = (disc) => {
        setSelectedDiscipline(disc);
        applyFilters(selectedRegion, disc, searchTerm, hasVideoOnly);
    };

    const handleHasVideoToggle = () => {
        const next = !hasVideoOnly;
        setHasVideoOnly(next);
        applyFilters(selectedRegion, selectedDiscipline, searchTerm, next);
    };

    const openCreateCustom = () => {
        setEditingTest(null);
        setFormData({
            name: '',
            body_region: selectedRegion !== 'all' ? selectedRegion : 'shoulder',
            aliases: '',
            purpose: '',
            procedure: '',
            positive_finding: '',
            interpretation_notes: '',
            disciplines: ['physio'],
            references: '',
        });
        setCustomModalOpen(true);
    };

    const openEditCustom = (test) => {
        setEditingTest(test);
        setFormData({
            name: test.name || '',
            body_region: test.body_region || 'shoulder',
            aliases: normalizeList(test.aliases).join(', '),
            purpose: test.purpose || '',
            procedure: test.procedure || '',
            positive_finding: test.positive_finding || '',
            interpretation_notes: test.interpretation_notes || '',
            disciplines: normalizeList(test.disciplines).length > 0 ? normalizeList(test.disciplines) : ['physio'],
            references: test.references || '',
        });
        setCustomModalOpen(true);
    };

    const handleSaveCustom = (e) => {
        e.preventDefault();
        setSaving(true);

        const payload = {
            ...formData,
            aliases: formData.aliases ? formData.aliases.split(',').map((s) => s.trim()).filter(Boolean) : [],
        };

        if (editingTest) {
            router.put(`/app/tests/${editingTest.id}`, payload, {
                preserveScroll: true,
                onSuccess: () => {
                    setCustomModalOpen(false);
                    setSaving(false);
                },
                onError: () => setSaving(false),
            });
        } else {
            router.post('/app/tests', payload, {
                preserveScroll: true,
                onSuccess: () => {
                    setCustomModalOpen(false);
                    setSaving(false);
                },
                onError: () => setSaving(false),
            });
        }
    };

    const handleDeleteCustom = (test) => {
        if (!confirm(`Delete custom test "${test.name}"?`)) return;
        setDeletingId(test.id);
        router.delete(`/app/tests/${test.id}`, {
            preserveScroll: true,
            onFinish: () => setDeletingId(null),
        });
    };

    const toggleDisciplineSelection = (discValue) => {
        setFormData((prev) => {
            const exists = prev.disciplines.includes(discValue);
            return {
                ...prev,
                disciplines: exists
                    ? prev.disciplines.filter((d) => d !== discValue)
                    : [...prev.disciplines, discValue],
            };
        });
    };

    const visibleRegions = safeBodyRegions.filter((r) => (regionCounts?.[r.value] ?? 0) > 0);
    const totalCount = tests?.total ?? safeTests.length;

    return (
        <AuthenticatedLayout title="Clinical Assessment Test Library">
            <Head title="Clinical Assessment Test Library" />

            <div className="max-w-7xl mx-auto w-full min-w-0 px-0 sm:px-2 lg:px-4 py-1 sm:py-4 space-y-4 sm:space-y-5">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
                    <div className="min-w-0">
                        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white flex items-start sm:items-center gap-2.5">
                            <Activity className="w-5 h-5 sm:w-6 sm:h-6 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5 sm:mt-0" />
                            <span>Clinical Assessment Test Library</span>
                        </h1>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            Evidence-based orthopedic and special tests with step-by-step animated guides and clinical criteria.
                            <span className="ml-1.5 sm:ml-2 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {libraryStats.total || totalCount} tests
                                {showVideos ? ` · ${libraryStats.with_video || 0} with video` : ''}
                            </span>
                        </p>
                    </div>

                    {canManageCustom && (
                        <button
                            type="button"
                            onClick={openCreateCustom}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold shadow-sm transition self-start sm:self-auto"
                        >
                            <Plus className="w-4 h-4" />
                            <span>Add Custom Test</span>
                        </button>
                    )}
                </div>

                {flash?.success && (
                    <div className="p-3.5 rounded-xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>{flash.success}</span>
                    </div>
                )}

                {flash?.error && (
                    <div className="p-3.5 rounded-xl border border-rose-500/20 bg-rose-500/10 text-rose-800 dark:text-rose-300 text-xs font-semibold flex items-center gap-2.5">
                        <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                        <span>{flash.error}</span>
                    </div>
                )}

                {/* Sticky Filter Bar + Horizontal Region Chips */}
                <div className="sticky top-0 z-20 -mx-4 px-4 sm:mx-0 sm:px-4 py-3 bg-slate-50/95 dark:bg-slate-950/95 sm:rounded-2xl backdrop-blur-md border-b sm:border border-slate-200/80 dark:border-slate-800/80 space-y-3">
                    <form onSubmit={handleSearchSubmit} className="flex flex-wrap items-center gap-2 sm:gap-2.5">
                        <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[220px]">
                            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                placeholder="Search tests by name, alias, or finding..."
                                aria-label="Search tests"
                                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                            />
                        </div>

                        <select
                            value={selectedDiscipline}
                            onChange={(e) => handleDisciplineSelect(e.target.value)}
                            aria-label="Filter by discipline"
                            className="min-w-0 max-w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
                        >
                            <option value="all">All Disciplines</option>
                            {safeDisciplines.map((d) => (
                                <option key={d.value} value={d.value}>{d.label}</option>
                            ))}
                        </select>

                        {showVideos && (
                            <button
                                type="button"
                                onClick={handleHasVideoToggle}
                                aria-pressed={hasVideoOnly}
                                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 ${
                                    hasVideoOnly
                                        ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-purple-400'
                                }`}
                            >
                                <Video className="w-3.5 h-3.5" />
                                <span>Has video</span>
                            </button>
                        )}

                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 ml-auto shrink-0">
                            {totalCount} {totalCount === 1 ? 'result' : 'results'}
                        </span>
                    </form>

                    {/* Horizontal Scrollable Body Region Chips */}
                    <div className="w-full max-w-full flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar" role="tablist" aria-label="Filter by body region">
                        <button
                            type="button"
                            role="tab"
                            aria-selected={selectedRegion === 'all'}
                            onClick={() => handleRegionSelect('all')}
                            className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 ${
                                selectedRegion === 'all'
                                    ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-purple-400'
                            }`}
                        >
                            All ({totalTests ?? totalCount})
                        </button>

                        {visibleRegions.map((r) => {
                            const active = selectedRegion === r.value;
                            return (
                                <button
                                    key={r.value}
                                    type="button"
                                    role="tab"
                                    aria-selected={active}
                                    onClick={() => handleRegionSelect(r.value)}
                                    className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 ${
                                        active
                                            ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-purple-400'
                                    }`}
                                >
                                    {r.label} ({regionCounts[r.value]})
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Results Grid */}
                {loading ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                        {Array.from({ length: 6 }).map((_, idx) => (
                            <div
                                key={idx}
                                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden animate-pulse"
                            >
                                <div className="aspect-video bg-slate-200 dark:bg-slate-800" />
                                <div className="p-4 space-y-2.5">
                                    <div className="h-4 w-2/3 bg-slate-200 dark:bg-slate-800 rounded" />
                                    <div className="h-3 w-full bg-slate-100 dark:bg-slate-800/70 rounded" />
                                    <div className="h-3 w-1/2 bg-slate-100 dark:bg-slate-800/70 rounded" />
                                </div>
                            </div>
                        ))}
                    </div>
                ) : safeTests.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-12 text-center space-y-2">
                        <Layers className="w-8 h-8 text-slate-400 mx-auto" />
                        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">No tests match your filters</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Try clearing your search or selecting a different body region.
                        </p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                        {safeTests.map((t) => (
                            <TestCard
                                key={t.id}
                                test={t}
                                showVideos={showVideos}
                                canManageCustom={canManageCustom}
                                onOpen={openTestModal}
                                onEdit={openEditCustom}
                                onDelete={handleDeleteCustom}
                                deletingId={deletingId}
                                prefersReducedMotion={prefersReducedMotion}
                                isTouchDevice={isTouchDevice}
                            />
                        ))}
                    </div>
                )}

                {/* Pagination */}
                {tests?.links && tests.links.length > 3 && (
                    <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2">
                        {tests.links.map((link, idx) => (
                            <button
                                key={idx}
                                type="button"
                                disabled={!link.url}
                                onClick={() => link.url && router.visit(link.url, { preserveState: true })}
                                dangerouslySetInnerHTML={{ __html: link.label }}
                                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                                    link.active
                                        ? 'bg-purple-600 text-white border-purple-600'
                                        : link.url
                                            ? 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-purple-400'
                                            : 'opacity-40 cursor-not-allowed border-slate-200 dark:border-slate-800'
                                }`}
                            />
                        ))}
                    </div>
                )}
            </div>

            {/* Theater Player Modal */}
            {viewingTest && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center sm:p-4 lg:p-6"
                    role="dialog"
                    aria-modal="true"
                    aria-label={`${viewingTest.name} demonstration and details`}
                >
                    <div
                        className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm"
                        onClick={() => closeTestModal()}
                    />

                    <div
                        ref={modalRef}
                        onTouchStart={(e) => {
                            touchStartXRef.current = e.changedTouches[0]?.clientX ?? null;
                        }}
                        onTouchEnd={(e) => {
                            if (touchStartXRef.current === null) return;
                            const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartXRef.current;
                            touchStartXRef.current = null;
                            if (dx > 60) goToPrevTest();
                            else if (dx < -60) goToNextTest();
                        }}
                        className="relative z-10 w-full h-full sm:h-auto sm:max-h-[92vh] max-w-6xl bg-white dark:bg-slate-900 sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
                    >
                        {/* Modal Top Bar */}
                        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 shrink-0">
                            <div className="flex items-center gap-2 min-w-0">
                                <span className="px-2 py-0.5 rounded-md bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 text-[10px] font-bold uppercase tracking-wider shrink-0">
                                    {viewingTest.body_region_label || viewingTest.body_region?.replace('_', ' / ')}
                                </span>
                                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                                    {viewingTest.name}
                                </h2>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                    type="button"
                                    disabled={currentIndex <= 0}
                                    onClick={goToPrevTest}
                                    aria-label="Previous test"
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
                                >
                                    <ChevronLeft className="w-4 h-4" />
                                    <span className="hidden sm:inline">Prev</span>
                                </button>
                                <button
                                    type="button"
                                    disabled={currentIndex < 0 || currentIndex >= safeTests.length - 1}
                                    onClick={goToNextTest}
                                    aria-label="Next test"
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
                                >
                                    <span className="hidden sm:inline">Next</span>
                                    <ChevronRight className="w-4 h-4" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => closeTestModal()}
                                    aria-label="Close modal"
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                        </div>

                        {/* Split Theater Content */}
                        <div className="flex-1 overflow-y-auto lg:overflow-hidden flex flex-col lg:flex-row">
                            {/* Left ~65%: Animated Picture Guide (or Video only if showVideos flag is enabled) */}
                            <div className="lg:w-[65%] bg-slate-950 p-4 sm:p-5 flex flex-col justify-center shrink-0 lg:overflow-y-auto">
                                {showVideos && viewingTest.video_url ? (
                                    <TestVideoPlayer
                                        src={viewingTest.video_url}
                                        poster={viewingTest.poster_url}
                                        title={viewingTest.name}
                                    />
                                ) : (
                                    <TestGuide
                                        test={viewingTest}
                                        activeStep={guideStep}
                                        onStepChange={setGuideStep}
                                        isPlaying={guidePlaying}
                                        onPlayingChange={setGuidePlaying}
                                    />
                                )}
                            </div>

                            {/* Right ~35%: Details Panel */}
                            <div className="lg:w-[35%] lg:overflow-y-auto p-4 sm:p-5 space-y-3.5 text-xs text-slate-700 dark:text-slate-200 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800">
                                <div>
                                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                        {viewingTest.name}
                                    </h3>
                                    {normalizeList(viewingTest.aliases).length > 0 && (
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                            Aliases: {normalizeList(viewingTest.aliases).join(', ')}
                                        </p>
                                    )}
                                    <div className="flex flex-wrap gap-1 mt-2">
                                        {normalizeList(viewingTest.disciplines).map((d, idx) => (
                                            <span
                                                key={idx}
                                                className="px-2 py-0.5 rounded text-[10px] font-semibold bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800"
                                            >
                                                {typeof d === 'object' ? (d.label || d.value) : d}
                                            </span>
                                        ))}
                                    </div>
                                </div>

                                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
                                    <h4 className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                                        Purpose
                                    </h4>
                                    <p className="leading-relaxed">
                                        {viewingTest.assesses || viewingTest.purpose || 'N/A'}
                                    </p>
                                </div>

                                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
                                    <h4 className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
                                        Step-by-Step Procedure
                                    </h4>
                                    <ol className="space-y-1.5">
                                        {viewingSteps.map((step, i) => {
                                            const isActive = i === guideStep;
                                            return (
                                                <li key={i}>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setGuideStep(i);
                                                            setGuidePlaying(false);
                                                        }}
                                                        className={`w-full text-left flex items-start gap-2 px-2.5 py-1.5 rounded-lg transition leading-relaxed ${
                                                            isActive
                                                                ? 'bg-[#EFE9FF] dark:bg-purple-950/70 text-[#1E0B3C] dark:text-white font-semibold'
                                                                : 'hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300'
                                                        }`}
                                                    >
                                                        <span
                                                            className={`shrink-0 w-5 h-5 rounded-full text-[10px] font-bold grid place-items-center mt-0.5 ${
                                                                isActive
                                                                    ? 'bg-[#5B2EFF] text-white'
                                                                    : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                                            }`}
                                                        >
                                                            {i + 1}
                                                        </span>
                                                        <span>{step}</span>
                                                    </button>
                                                </li>
                                            );
                                        })}
                                    </ol>
                                </div>

                                <div
                                    ref={positiveCardRef}
                                    className={`p-3 rounded-xl border border-l-4 border-l-[#DB2777] text-slate-800 dark:text-slate-100 transition-all duration-300 ${
                                        isPositiveActive
                                            ? 'bg-[#DB2777]/15 dark:bg-[#DB2777]/25 border-[#DB2777] ring-2 ring-[#DB2777]/45 shadow-[0_0_20px_rgba(219,39,119,0.28)]'
                                            : 'bg-[#DB2777]/5 dark:bg-[#DB2777]/10 border-[#DB2777]/25'
                                    }`}
                                >
                                    <h4 className="text-[11px] font-bold text-[#DB2777] uppercase tracking-wider mb-1">
                                        Positive Finding Criteria
                                    </h4>
                                    <p className="leading-relaxed">{viewingTest.positive_finding || 'N/A'}</p>
                                </div>

                                {viewingTest.negative_finding && (
                                    <div
                                        ref={negativeCardRef}
                                        className={`p-3 rounded-xl border border-l-4 border-l-[#0D9488] text-slate-800 dark:text-slate-100 transition-all duration-300 ${
                                            isNegativeActive
                                                ? 'bg-[#0D9488]/15 dark:bg-[#0D9488]/25 border-[#0D9488] ring-2 ring-[#0D9488]/45 shadow-[0_0_20px_rgba(13,148,136,0.28)]'
                                                : 'bg-[#0D9488]/5 dark:bg-[#0D9488]/10 border-[#0D9488]/25'
                                        }`}
                                    >
                                        <h4 className="text-[11px] font-bold text-[#0D9488] uppercase tracking-wider mb-1">
                                            Normal / Negative Finding
                                        </h4>
                                        <p className="leading-relaxed">{viewingTest.negative_finding}</p>
                                    </div>
                                )}

                                {viewingTest.clinical_tip && (
                                    viewingTest.clinical_tip.startsWith('SAFETY:') ? (
                                        <div className="p-3 rounded-xl border-2 border-red-500/60 bg-red-50 dark:bg-red-950/30 text-red-950 dark:text-red-100 flex items-start gap-2.5">
                                            <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                                            <div>
                                                <h4 className="text-[11px] font-bold text-red-700 dark:text-red-300 uppercase tracking-wider mb-0.5">
                                                    Safety Warning
                                                </h4>
                                                <p className="leading-relaxed font-medium">{viewingTest.clinical_tip}</p>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="p-3 rounded-xl border border-dashed border-[#5B2EFF]/40 bg-[#F7F4FF] dark:bg-purple-950/20 text-[#1E0B3C] dark:text-purple-100 flex items-start gap-2">
                                            <Lightbulb className="w-4 h-4 text-[#8200db] dark:text-purple-400 shrink-0 mt-0.5" />
                                            <div>
                                                <h4 className="text-[11px] font-bold text-[#8200db] dark:text-purple-300 uppercase tracking-wider mb-0.5">
                                                    Clinical Tip
                                                </h4>
                                                <p className="leading-relaxed">{viewingTest.clinical_tip}</p>
                                            </div>
                                        </div>
                                    )
                                )}

                                {viewingTest.interpretation_notes && (
                                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
                                        <h4 className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                                            Clinical Interpretation & Accuracy
                                        </h4>
                                        <p className="leading-relaxed">{viewingTest.interpretation_notes}</p>
                                    </div>
                                )}

                                {viewingTest.references && (
                                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
                                        <h4 className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                                            References
                                        </h4>
                                        <p className="text-slate-500 italic text-[11px] break-words">
                                            {renderReferencesWithLinks(viewingTest.references)}
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Add / Edit Clinic Custom Test Modal */}
            {customModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => !saving && setCustomModalOpen(false)} />
                    <div className="relative w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl p-6 space-y-4 z-10 text-xs text-slate-800 dark:text-slate-200">
                        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                <Building2 className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                                <span>{editingTest ? 'Edit Clinic Custom Test' : 'Add Custom Assessment Test'}</span>
                            </h3>
                            <button
                                type="button"
                                disabled={saving}
                                onClick={() => setCustomModalOpen(false)}
                                className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleSaveCustom} className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block font-semibold mb-1">
                                        Test Name <span className="text-rose-500">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        value={formData.name}
                                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                        placeholder="e.g. Modified Thomas Test"
                                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="block font-semibold mb-1">
                                        Body Region <span className="text-rose-500">*</span>
                                    </label>
                                    <select
                                        value={formData.body_region}
                                        onChange={(e) => setFormData({ ...formData, body_region: e.target.value })}
                                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                        required
                                    >
                                        {safeBodyRegions.map((r) => (
                                            <option key={r.value} value={r.value}>{r.label}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="block font-semibold mb-1">
                                    Aliases / Alternate Names (comma-separated)
                                </label>
                                <input
                                    type="text"
                                    value={formData.aliases}
                                    onChange={(e) => setFormData({ ...formData, aliases: e.target.value })}
                                    placeholder="e.g. Rectus Femoris Tightness Test"
                                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                />
                            </div>

                            <div>
                                <label className="block font-semibold mb-1">Target Disciplines</label>
                                <div className="flex flex-wrap gap-2 pt-1">
                                    {safeDisciplines.map((d) => {
                                        const checked = formData.disciplines.includes(d.value);
                                        return (
                                            <button
                                                key={d.value}
                                                type="button"
                                                onClick={() => toggleDisciplineSelection(d.value)}
                                                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                                                    checked
                                                        ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                                                        : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
                                                }`}
                                            >
                                                {d.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div>
                                <label className="block font-semibold mb-1">
                                    Clinical Purpose <span className="text-rose-500">*</span>
                                </label>
                                <textarea
                                    rows="2"
                                    value={formData.purpose}
                                    onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                    required
                                />
                            </div>

                            <div>
                                <label className="block font-semibold mb-1">
                                    Step-by-Step Procedure <span className="text-rose-500">*</span>
                                </label>
                                <textarea
                                    rows="3"
                                    value={formData.procedure}
                                    onChange={(e) => setFormData({ ...formData, procedure: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                    required
                                />
                            </div>

                            <div>
                                <label className="block font-semibold mb-1">
                                    Positive Finding Criteria <span className="text-rose-500">*</span>
                                </label>
                                <textarea
                                    rows="2"
                                    value={formData.positive_finding}
                                    onChange={(e) => setFormData({ ...formData, positive_finding: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                    required
                                />
                            </div>

                            <div>
                                <label className="block font-semibold mb-1">Clinical Notes (Optional)</label>
                                <textarea
                                    rows="2"
                                    value={formData.interpretation_notes}
                                    onChange={(e) => setFormData({ ...formData, interpretation_notes: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                />
                            </div>

                            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                                <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => setCustomModalOpen(false)}
                                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold flex items-center gap-2 shadow-sm transition disabled:opacity-50"
                                >
                                    <Check className="w-4 h-4" />
                                    <span>{editingTest ? 'Update Test' : 'Save Test'}</span>
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </AuthenticatedLayout>
    );
}
