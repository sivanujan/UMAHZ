import React, { useEffect, useRef, useState } from 'react';
import { Head, Link } from '@inertiajs/react';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import {
    ArrowLeft,
    ChevronLeft,
    ChevronRight,
    AlertTriangle,
    ShieldAlert,
    Ban,
    Maximize2,
    X,
    Info,
    Volume2,
    Pause,
    FileText,
} from 'lucide-react';

const SPEED_OPTIONS = [0.75, 1, 1.25];

const formatAudioTime = (seconds) => {
    if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
    const whole = Math.floor(seconds);
    const mins = Math.floor(whole / 60);
    const secs = whole % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
};

const renderIndication = (text) => {
    const colonIdx = text.indexOf(':');
    if (colonIdx > 0) {
        return (
            <>
                <strong className="font-semibold text-slate-900 dark:text-white">
                    {text.slice(0, colonIdx + 1)}
                </strong>
                {text.slice(colonIdx + 1)}
            </>
        );
    }
    return text;
};

function PointAudioPlayer({ code, pinyin, audioUrl, audioSeconds, transcript }) {
    const audioRef = useRef(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(Number.isFinite(audioSeconds) && audioSeconds > 0 ? audioSeconds : 0);
    const [playbackRate, setPlaybackRate] = useState(1);
    const [showTranscript, setShowTranscript] = useState(false);
    const [hasError, setHasError] = useState(false);

    useEffect(() => {
        return () => {
            const el = audioRef.current;
            if (el) {
                el.pause();
                el.currentTime = 0;
            }
        };
    }, []);

    useEffect(() => {
        if (audioRef.current) {
            audioRef.current.playbackRate = playbackRate;
        }
    }, [playbackRate]);

    const togglePlay = async () => {
        const el = audioRef.current;
        if (!el) return;

        if (isPlaying) {
            el.pause();
            setIsPlaying(false);
            return;
        }

        setHasError(false);
        el.playbackRate = playbackRate;
        try {
            await el.play();
            setIsPlaying(true);
        } catch {
            setIsPlaying(false);
            setHasError(true);
        }
    };

    const handleSeek = (e) => {
        const nextTime = Number(e.target.value);
        setCurrentTime(nextTime);
        if (audioRef.current) {
            audioRef.current.currentTime = nextTime;
        }
    };

    return (
        <div className="rounded-xl border border-purple-200/80 dark:border-purple-800/60 bg-purple-50/60 dark:bg-purple-950/20 p-3.5 space-y-2.5">
            <audio
                ref={audioRef}
                src={audioUrl}
                preload="none"
                onLoadedMetadata={(e) => {
                    if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
                        setDuration(e.currentTarget.duration);
                    }
                }}
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                onEnded={() => {
                    setIsPlaying(false);
                    setCurrentTime(0);
                }}
                onPause={() => setIsPlaying(false)}
                onPlay={() => setIsPlaying(true)}
                onError={() => {
                    setIsPlaying(false);
                    setHasError(true);
                }}
            />

            <div className="flex flex-wrap items-center gap-3">
                <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={isPlaying ? `Pause ${code} ${pinyin} voice` : `Listen to ${code} ${pinyin} voice`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    <span>{isPlaying ? 'Pause' : 'Listen'}</span>
                </button>

                <div className="flex-1 min-w-[140px] flex items-center gap-2.5">
                    <input
                        type="range"
                        min={0}
                        max={duration > 0 ? duration : 0}
                        step="0.1"
                        value={Math.min(currentTime, duration > 0 ? duration : 0)}
                        onChange={handleSeek}
                        aria-label="Audio progress"
                        className="w-full accent-purple-600 cursor-pointer"
                    />
                    <span className="text-xs font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                        {formatAudioTime(currentTime)} / {formatAudioTime(duration)}
                    </span>
                </div>

                <div className="flex items-center gap-1" role="group" aria-label="Playback speed">
                    {SPEED_OPTIONS.map((rate) => (
                        <button
                            key={rate}
                            type="button"
                            onClick={() => setPlaybackRate(rate)}
                            aria-pressed={playbackRate === rate}
                            aria-label={`Playback speed ${rate}x`}
                            className={`px-2 py-1 rounded-md text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-purple-500 ${
                                playbackRate === rate
                                    ? 'bg-purple-600 text-white'
                                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                        >
                            {rate}x
                        </button>
                    ))}
                </div>
            </div>

            {hasError && (
                <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
                    Voice is not available right now.
                </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <p className="text-slate-500 dark:text-slate-400">
                    Computer-generated voice. Always check the written text.
                </p>
                {transcript && (
                    <button
                        type="button"
                        onClick={() => setShowTranscript((prev) => !prev)}
                        aria-expanded={showTranscript}
                        className="inline-flex items-center gap-1 font-medium text-purple-600 dark:text-purple-400 hover:underline focus:outline-none focus:ring-2 focus:ring-purple-500 rounded"
                    >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{showTranscript ? 'Hide transcript' : 'Show transcript'}</span>
                    </button>
                )}
            </div>

            {showTranscript && transcript && (
                <div className="pt-2 border-t border-purple-200/70 dark:border-purple-800/50 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                    {transcript}
                </div>
            )}
        </div>
    );
}

export default function AcupuncturePoint({ point, previousPoint = null, nextPoint = null }) {
    const [posterExpanded, setPosterExpanded] = useState(false);

    useEffect(() => {
        if (!posterExpanded) return;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') setPosterExpanded(false);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [posterExpanded]);

    return (
        <AuthenticatedLayout>
            <Head title={`${point.code} ${point.pinyin} — Acupuncture Point`} />

            <div className="py-6 space-y-6">
                {/* Breadcrumb */}
                <div className="flex flex-wrap items-center gap-2 text-sm">
                    <Link
                        href="/app/acupuncture"
                        className="inline-flex items-center gap-1 font-medium text-purple-600 dark:text-purple-400 hover:underline focus:outline-none focus:ring-2 focus:ring-purple-500 rounded"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        Acupuncture Points
                    </Link>
                    {point.meridian && (
                        <>
                            <span className="text-slate-400">/</span>
                            <Link
                                href={`/app/acupuncture/meridians/${point.meridian.slug}`}
                                className="font-medium text-purple-600 dark:text-purple-400 hover:underline focus:outline-none focus:ring-2 focus:ring-purple-500 rounded"
                            >
                                {point.meridian.name} ({point.meridian.code})
                            </Link>
                        </>
                    )}
                    <span className="text-slate-400">/</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{point.code}</span>
                </div>

                {/* Main Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Left: Poster */}
                    <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80 p-4 space-y-3">
                        {point.poster_url && (
                            <>
                                <button
                                    type="button"
                                    onClick={() => setPosterExpanded(true)}
                                    className="w-full rounded-xl overflow-hidden bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                    aria-label={`Enlarge ${point.code} ${point.pinyin} poster`}
                                >
                                    <img
                                        src={point.poster_url}
                                        alt={`${point.code} ${point.pinyin} point location`}
                                        loading="lazy"
                                        className="w-full object-contain max-h-[460px] mx-auto"
                                    />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPosterExpanded(true)}
                                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                >
                                    <Maximize2 className="w-3.5 h-3.5" />
                                    Click to enlarge poster
                                </button>
                            </>
                        )}
                    </div>

                    {/* Right: Details */}
                    <div className="lg:col-span-7 space-y-4">
                        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80 p-5 space-y-4">
                            <div>
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <span className="px-3 py-1 rounded-xl text-sm font-bold bg-purple-600 text-white">
                                        {point.code}
                                    </span>
                                    <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                                        {point.pinyin}
                                    </h1>
                                    <span className="text-xl text-slate-500 dark:text-slate-400">
                                        {point.chinese}
                                    </span>
                                </div>
                                <p className="mt-1 text-base font-medium text-slate-700 dark:text-slate-300">
                                    {point.english}
                                </p>
                                {point.point_type && (
                                    <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                                        {point.point_type}
                                    </p>
                                )}
                            </div>

                            {/* Safety Labels & Warnings */}
                            {point.do_not_needle && (
                                <div className="p-3 rounded-xl border-2 border-rose-600 bg-rose-50 dark:bg-rose-950/40 text-rose-950 dark:text-rose-100 flex items-center gap-2.5">
                                    <Ban className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                                    <span className="text-sm font-bold uppercase tracking-wide">Do not needle</span>
                                </div>
                            )}

                            {point.high_risk && (
                                <div className="p-3.5 rounded-xl border-2 border-red-500/70 bg-red-50 dark:bg-red-950/30 text-red-950 dark:text-red-100 flex items-start gap-2.5">
                                    <ShieldAlert className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                                    <div>
                                        <h2 className="text-xs font-bold uppercase tracking-wider text-red-700 dark:text-red-300">
                                            High Risk Point
                                        </h2>
                                        <p className="text-sm mt-0.5">
                                            Requires strict anatomical precision and caution.
                                        </p>
                                    </div>
                                </div>
                            )}

                            {point.pregnancy_caution && (
                                <div className="p-3.5 rounded-xl border-2 border-orange-500/70 bg-orange-50 dark:bg-orange-950/30 text-orange-950 dark:text-orange-100 flex items-start gap-2.5">
                                    <AlertTriangle className="w-5 h-5 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
                                    <div>
                                        <h2 className="text-xs font-bold uppercase tracking-wider text-orange-700 dark:text-orange-300">
                                            Pregnancy Caution
                                        </h2>
                                        <p className="text-sm mt-0.5">
                                            Avoid or take care in pregnancy.
                                        </p>
                                    </div>
                                </div>
                            )}

                            {point.audio_url && (
                                <PointAudioPlayer
                                    key={point.code}
                                    code={point.code}
                                    pinyin={point.pinyin}
                                    audioUrl={point.audio_url}
                                    audioSeconds={point.audio_seconds}
                                    transcript={point.audio_transcript}
                                />
                            )}

                            {/* Location & How to find */}
                            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                                <div>
                                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                                        Location
                                    </h2>
                                    <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                                        {point.location}
                                    </p>
                                </div>

                                {point.how_to_find && (
                                    <div>
                                        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                                            How to Find
                                        </h2>
                                        <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                                            {point.how_to_find}
                                        </p>
                                    </div>
                                )}
                            </div>

                            {/* Needle depth & angle */}
                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                                {point.do_not_needle && (
                                    <div className="p-2.5 rounded-xl border border-rose-500/60 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 flex items-center gap-2 text-xs font-bold uppercase tracking-wide">
                                        <Ban className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                                        <span>Do not needle</span>
                                    </div>
                                )}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
                                        <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                                            Needle Depth
                                        </h2>
                                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                                            {point.needle_depth || (point.do_not_needle ? 'Do not needle' : 'N/A')}
                                        </p>
                                    </div>
                                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800">
                                        <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                                            Needle Angle
                                        </h2>
                                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                                            {point.needle_angle || 'N/A'}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {/* Functions */}
                            {Array.isArray(point.functions) && point.functions.length > 0 && (
                                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                                        Functions
                                    </h2>
                                    <ul className="list-disc list-inside space-y-1 text-sm text-slate-800 dark:text-slate-100">
                                        {point.functions.map((fn, idx) => (
                                            <li key={idx}>{fn}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            {/* Indications */}
                            {Array.isArray(point.uses) && point.uses.length > 0 && (
                                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                                        Indications
                                    </h2>
                                    <ul className="list-disc list-inside space-y-1 text-sm text-slate-800 dark:text-slate-100">
                                        {point.uses.map((u, idx) => (
                                            <li key={idx}>{renderIndication(u)}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            {/* Cautions */}
                            {point.cautions && (
                                <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60">
                                    <h2 className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 mb-1">
                                        Cautions
                                    </h2>
                                    <p className="text-sm text-amber-950 dark:text-amber-100 leading-relaxed">
                                        {point.cautions}
                                    </p>
                                </div>
                            )}
                        </div>

                        {/* Disclaimer */}
                        <div className="rounded-xl border border-slate-200 dark:border-slate-700/70 bg-slate-50/80 dark:bg-slate-900/60 px-4 py-3 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                            <Info className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
                            <span>For trained, licensed practitioners only. Traditional uses are not medical claims.</span>
                        </div>

                        {/* Prev / Next Navigation */}
                        <div className="flex items-center justify-between gap-3 pt-1">
                            {previousPoint ? (
                                <Link
                                    href={`/app/acupuncture/points/${previousPoint.slug}`}
                                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80 text-sm font-medium text-slate-800 dark:text-slate-100 hover:border-purple-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                >
                                    <ChevronLeft className="w-4 h-4" />
                                    <span>
                                        {previousPoint.code} {previousPoint.pinyin}
                                    </span>
                                </Link>
                            ) : (
                                <span />
                            )}

                            {nextPoint ? (
                                <Link
                                    href={`/app/acupuncture/points/${nextPoint.slug}`}
                                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80 text-sm font-medium text-slate-800 dark:text-slate-100 hover:border-purple-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
                                >
                                    <span>
                                        {nextPoint.code} {nextPoint.pinyin}
                                    </span>
                                    <ChevronRight className="w-4 h-4" />
                                </Link>
                            ) : (
                                <span />
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Poster Lightbox Modal */}
            {posterExpanded && point.poster_url && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label={`${point.code} ${point.pinyin} poster enlarged`}
                    onClick={() => setPosterExpanded(false)}
                    className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="relative max-w-4xl w-full bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-2xl"
                    >
                        <button
                            type="button"
                            onClick={() => setPosterExpanded(false)}
                            aria-label="Close enlarged poster"
                            className="absolute top-3 right-3 p-2 rounded-full bg-slate-900/80 text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-white"
                        >
                            <X className="w-5 h-5" />
                        </button>
                        <img
                            src={point.poster_url}
                            alt={`${point.code} ${point.pinyin} point location`}
                            className="w-full max-h-[85vh] object-contain rounded-xl"
                        />
                    </div>
                </div>
            )}
        </AuthenticatedLayout>
    );
}
