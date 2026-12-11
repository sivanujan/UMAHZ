import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Play,
    Pause,
    ChevronLeft,
    ChevronRight,
    Download,
    Maximize2,
    X,
    Activity,
} from 'lucide-react';
import './TestGuide.css';

const STEP_DURATION_MS = 3500;

export const parseTestSteps = (test) => {
    if (Array.isArray(test?.steps) && test.steps.length > 0) {
        return test.steps.filter(Boolean);
    }
    if (!test?.procedure) return [];
    const byNumbers = String(test.procedure)
        .split(/(?=\b\d+\.\s)/)
        .map((s) => s.replace(/^\d+\.\s*/, '').trim())
        .filter(Boolean);
    if (byNumbers.length > 1) return byNumbers;
    return String(test.procedure)
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
};

export default function TestGuide({
    test,
    activeStep,
    onStepChange,
    isPlaying,
    onPlayingChange,
    className = '',
}) {
    const steps = useMemo(() => parseTestSteps(test), [test]);
    const hotspots = useMemo(
        () => (Array.isArray(test?.hotspots) ? test.hotspots : []),
        [test?.hotspots]
    );

    const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
    const [internalStep, setInternalStep] = useState(0);
    const [internalPlaying, setInternalPlaying] = useState(true);
    const [posterOpen, setPosterOpen] = useState(false);

    const step = activeStep !== undefined ? activeStep : internalStep;
    const playing = isPlaying !== undefined ? isPlaying : internalPlaying;

    const setStep = useCallback(
        (updater) => {
            const next = typeof updater === 'function' ? updater(step) : updater;
            if (onStepChange) {
                onStepChange(next);
            } else {
                setInternalStep(next);
            }
        },
        [step, onStepChange]
    );

    const setPlaying = useCallback(
        (updater) => {
            const next = typeof updater === 'function' ? updater(playing) : updater;
            if (onPlayingChange) {
                onPlayingChange(next);
            } else {
                setInternalPlaying(next);
            }
        },
        [playing, onPlayingChange]
    );

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
        setPrefersReducedMotion(mq.matches);
        if (mq.matches) {
            setPlaying(false);
        }
        const onChange = (e) => {
            setPrefersReducedMotion(e.matches);
            if (e.matches) {
                setPlaying(false);
            }
        };
        mq.addEventListener?.('change', onChange);
        return () => mq.removeEventListener?.('change', onChange);
    }, []);

    // Reset to step 1 and restart auto-play when test changes
    useEffect(() => {
        setInternalStep(0);
        setInternalPlaying(!prefersReducedMotion);
        setPosterOpen(false);
    }, [test?.id, prefersReducedMotion]);

    // Auto-advance every ~3.5s
    useEffect(() => {
        if (!playing || prefersReducedMotion || steps.length <= 1) return;
        const timer = setTimeout(() => {
            setStep((s) => (s + 1) % steps.length);
        }, STEP_DURATION_MS);
        return () => clearTimeout(timer);
    }, [step, playing, prefersReducedMotion, steps.length, setStep]);

    const goPrev = useCallback(() => {
        if (steps.length === 0) return;
        setStep((s) => (s - 1 + steps.length) % steps.length);
    }, [steps.length, setStep]);

    const goNext = useCallback(() => {
        if (steps.length === 0) return;
        setStep((s) => (s + 1) % steps.length);
    }, [steps.length, setStep]);

    // Left / Right arrow keys change steps while guide is open
    useEffect(() => {
        if (!test || posterOpen) return;
        const onKeyDown = (e) => {
            const tag = e.target?.tagName?.toLowerCase();
            if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
            if (e.key === 'ArrowLeft') {
                e.preventDefault();
                setPlaying(false);
                goPrev();
            } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                setPlaying(false);
                goNext();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [test, posterOpen, goPrev, goNext, setPlaying]);

    // Close poster lightbox on Escape
    useEffect(() => {
        if (!posterOpen) return;
        const onKey = (e) => {
            if (e.key === 'Escape') {
                e.stopPropagation();
                setPosterOpen(false);
            }
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [posterOpen]);

    if (!test) return null;

    const imageUrl =
        test.image_url ||
        (test.image_path ? `/${test.image_path.replace(/^\/+/, '')}` : null);
    const posterWebpUrl =
        test.poster_url ||
        (test.poster_path ? `/${test.poster_path.replace(/^\/+/, '')}` : null);
    const posterPngUrl =
        test.poster_png_url ||
        (test.poster_png_path ? `/${test.poster_png_path.replace(/^\/+/, '')}` : null);

    const safeStep = steps.length > 0 ? step % steps.length : 0;
    const activeHotspots = hotspots.filter((h) => Number(h?.step) === safeStep + 1);

    return (
        <div
            aria-label={`${test.name} animated picture guide`}
            className={`w-full flex flex-col gap-3 ${className}`}
        >
            {/* Aspect-ratio-locked Photo Stage + Ken Burns + Hotspots + Slide-up Caption */}
            <div className="relative overflow-hidden rounded-2xl aspect-[1376/768] bg-slate-900 border border-slate-800 shadow-[0_12px_32px_rgba(91,46,255,0.18)]">
                {imageUrl ? (
                    <img
                        key={prefersReducedMotion ? 'static' : `${test.id}-${safeStep}`}
                        src={imageUrl}
                        alt={test.name}
                        width={1376}
                        height={768}
                        loading="lazy"
                        className={`w-full h-full object-cover select-none ${
                            prefersReducedMotion ? '' : 'umahz-ken-burns'
                        }`}
                    />
                ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-slate-400">
                        <Activity className="w-10 h-10 opacity-50" />
                        <span className="text-xs font-semibold">Picture guide coming soon</span>
                    </div>
                )}

                {/* Data-driven Hotspots (active step only) */}
                {activeHotspots.map((spot, idx) => {
                    const x = Math.max(0, Math.min(100, Number(spot.x) || 0));
                    const y = Math.max(0, Math.min(100, Number(spot.y) || 0));
                    const angle = Number(spot.angle) || 0;
                    const isArrow = spot.type === 'arrow';

                    return (
                        <div
                            key={`${safeStep}-${idx}`}
                            style={{ left: `${x}%`, top: `${y}%` }}
                            className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none z-10 flex flex-col items-center"
                        >
                            {isArrow ? (
                                <div
                                    style={{ transform: `rotate(${angle}deg)` }}
                                    className="flex items-center justify-center drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)]"
                                >
                                    <svg
                                        width="44"
                                        height="44"
                                        viewBox="0 0 44 44"
                                        fill="none"
                                        aria-hidden="true"
                                    >
                                        <path
                                            d="M8 22H34M34 22L24 12M34 22L24 32"
                                            stroke="#FFFFFF"
                                            strokeWidth="5"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                        />
                                        <path
                                            d="M8 22H34M34 22L24 12M34 22L24 32"
                                            stroke="#5B2EFF"
                                            strokeWidth="3"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            className="umahz-arrow-stroke"
                                        />
                                    </svg>
                                </div>
                            ) : (
                                <div className="relative flex items-center justify-center">
                                    <span className="umahz-hotspot-ring absolute w-10 h-10 rounded-full bg-[#5B2EFF]/50" />
                                    <span className="relative w-4 h-4 rounded-full bg-[#5B2EFF] border-2 border-white shadow-md" />
                                </div>
                            )}

                            {spot.label && (
                                <span className="mt-1 whitespace-nowrap px-2 py-0.5 rounded-md bg-slate-950/90 text-white text-[10px] font-semibold shadow-sm">
                                    {spot.label}
                                </span>
                            )}
                        </div>
                    );
                })}

                {/* Slide-up Step Caption */}
                {steps.length > 0 && (
                    <div
                        key={prefersReducedMotion ? 'caption-static' : `caption-${test.id}-${safeStep}`}
                        className={`absolute left-2.5 right-2.5 bottom-2.5 sm:left-4 sm:right-4 sm:bottom-4 bg-white/95 backdrop-blur-sm rounded-xl px-3 py-2.5 sm:px-4 sm:py-3 flex items-center gap-2.5 sm:gap-3 shadow-lg border border-[#5B2EFF]/20 ${
                            prefersReducedMotion ? '' : 'umahz-slide-up'
                        }`}
                    >
                        <span className="shrink-0 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#5B2EFF] text-white font-bold text-xs sm:text-sm grid place-items-center shadow-xs">
                            {safeStep + 1}
                        </span>
                        <p className="text-xs sm:text-sm font-medium text-[#1E0B3C] leading-snug">
                            {steps[safeStep]}
                        </p>
                    </div>
                )}
            </div>

            {/* Dark-theme Playback Controls + Poster Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
                {steps.length > 0 && (
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => {
                                setPlaying(false);
                                goPrev();
                            }}
                            aria-label="Previous step"
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800 hover:bg-[#5B2EFF] text-slate-200 hover:text-white border border-slate-700 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B2EFF]"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </button>

                        {!prefersReducedMotion && steps.length > 1 && (
                            <button
                                type="button"
                                onClick={() => setPlaying((p) => !p)}
                                aria-label={playing ? 'Pause guide' : 'Play guide'}
                                className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg bg-[#5B2EFF] hover:bg-[#8200db] text-white text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B2EFF]"
                            >
                                {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                                <span>{playing ? 'Pause' : 'Play'}</span>
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={() => {
                                setPlaying(false);
                                goNext();
                            }}
                            aria-label="Next step"
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800 hover:bg-[#5B2EFF] text-slate-200 hover:text-white border border-slate-700 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B2EFF]"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>

                        {/* Progress Dots */}
                        <div className="flex items-center gap-1.5 ml-1" role="tablist" aria-label="Step progress">
                            {steps.map((_, i) => (
                                <button
                                    key={i}
                                    type="button"
                                    role="tab"
                                    aria-selected={i === safeStep}
                                    aria-label={`Go to step ${i + 1}`}
                                    onClick={() => {
                                        setStep(i);
                                        setPlaying(false);
                                    }}
                                    className={`h-2 rounded-full transition-all duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B2EFF] ${
                                        i === safeStep
                                            ? 'w-6 bg-[#5B2EFF]'
                                            : 'w-2 bg-slate-700 hover:bg-slate-500'
                                    }`}
                                />
                            ))}
                        </div>
                    </div>
                )}

                {/* Small Poster Buttons */}
                {(posterWebpUrl || posterPngUrl) && (
                    <div className="flex items-center gap-2 ml-auto">
                        {posterWebpUrl && (
                            <button
                                type="button"
                                onClick={() => setPosterOpen(true)}
                                className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B2EFF]"
                            >
                                <Maximize2 className="w-3.5 h-3.5 text-[#A78BFA]" />
                                <span>View poster</span>
                            </button>
                        )}

                        {posterPngUrl && (
                            <a
                                href={posterPngUrl}
                                download
                                className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B2EFF]"
                            >
                                <Download className="w-3.5 h-3.5 text-[#A78BFA]" />
                                <span>Download poster</span>
                            </a>
                        )}
                    </div>
                )}
            </div>

            {/* Poster Lightbox Modal */}
            {posterOpen && posterWebpUrl && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label={`${test.name} clinical poster`}
                    className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm"
                    onClick={() => setPosterOpen(false)}
                >
                    <div
                        className="relative max-w-2xl w-full max-h-[90vh] flex flex-col items-center umahz-lightbox-in"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <button
                            type="button"
                            onClick={() => setPosterOpen(false)}
                            aria-label="Close poster"
                            className="absolute -top-3 -right-3 z-10 w-9 h-9 rounded-full bg-white text-[#1E0B3C] shadow-lg flex items-center justify-center hover:bg-[#EFE9FF] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B2EFF]"
                        >
                            <X className="w-4 h-4" />
                        </button>
                        <img
                            src={posterWebpUrl}
                            alt={`${test.name} poster`}
                            width={1080}
                            height={1350}
                            loading="lazy"
                            className="max-h-[85vh] w-auto rounded-2xl shadow-2xl object-contain bg-white"
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
