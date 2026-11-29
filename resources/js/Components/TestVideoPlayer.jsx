import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    Play,
    Pause,
    Repeat,
    FlipHorizontal2,
    StepBack,
    StepForward,
    Maximize,
    Minimize,
    PictureInPicture2,
    HelpCircle,
} from 'lucide-react';

const SPEEDS = [0.25, 0.5, 0.75, 1];
const FRAME_STEP = 1 / 30;

const formatTime = (secs) => {
    if (!Number.isFinite(secs) || secs < 0) return '0:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
};

export default function TestVideoPlayer({
    src,
    poster,
    title = 'Demonstration video',
    enableShortcuts = true,
    className = '',
}) {
    const containerRef = useRef(null);
    const videoRef = useRef(null);
    const progressRef = useRef(null);
    const hideTimerRef = useRef(null);

    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [bufferedPct, setBufferedPct] = useState(0);
    const [speed, setSpeed] = useState(1);
    const [isLooping, setIsLooping] = useState(true);
    const [isMirrored, setIsMirrored] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [controlsVisible, setControlsVisible] = useState(true);
    const [showShortcuts, setShowShortcuts] = useState(false);

    const pipSupported = typeof document !== 'undefined' && Boolean(document.pictureInPictureEnabled);

    const scheduleHideControls = useCallback(() => {
        setControlsVisible(true);
        if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
        if (isPlaying) {
            hideTimerRef.current = setTimeout(() => {
                setControlsVisible(false);
            }, 2000);
        }
    }, [isPlaying]);

    useEffect(() => {
        if (!isPlaying) {
            setControlsVisible(true);
            if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
        } else {
            scheduleHideControls();
        }
        return () => {
            if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
        };
    }, [isPlaying, scheduleHideControls]);

    // Reset state when src changes
    useEffect(() => {
        const v = videoRef.current;
        setIsPlaying(false);
        setCurrentTime(0);
        setDuration(0);
        setBufferedPct(0);
        setControlsVisible(true);
        if (v) {
            v.playbackRate = speed;
            v.loop = isLooping;
        }
    }, [src]);

    useEffect(() => {
        if (videoRef.current) {
            videoRef.current.playbackRate = speed;
        }
    }, [speed]);

    useEffect(() => {
        if (videoRef.current) {
            videoRef.current.loop = isLooping;
        }
    }, [isLooping]);

    useEffect(() => {
        const onFsChange = () => {
            setIsFullscreen(Boolean(document.fullscreenElement));
        };
        document.addEventListener('fullscreenchange', onFsChange);
        return () => document.removeEventListener('fullscreenchange', onFsChange);
    }, []);

    const togglePlay = useCallback(() => {
        const v = videoRef.current;
        if (!v) return;
        if (v.paused) {
            v.play().catch(() => {});
        } else {
            v.pause();
        }
    }, []);

    const seekBy = useCallback((delta) => {
        const v = videoRef.current;
        if (!v || !Number.isFinite(v.duration)) return;
        v.currentTime = Math.max(0, Math.min(v.duration, v.currentTime + delta));
        setCurrentTime(v.currentTime);
        scheduleHideControls();
    }, [scheduleHideControls]);

    const stepFrame = useCallback((dir) => {
        const v = videoRef.current;
        if (!v) return;
        if (!v.paused) v.pause();
        const max = Number.isFinite(v.duration) ? v.duration : 9999;
        v.currentTime = Math.max(0, Math.min(max, v.currentTime + dir * FRAME_STEP));
        setCurrentTime(v.currentTime);
    }, []);

    const toggleFullscreen = useCallback(() => {
        const el = containerRef.current;
        if (!el) return;
        if (!document.fullscreenElement) {
            el.requestFullscreen?.().catch(() => {});
        } else {
            document.exitFullscreen?.().catch(() => {});
        }
    }, []);

    const togglePip = useCallback(() => {
        const v = videoRef.current;
        if (!v || !pipSupported) return;
        if (document.pictureInPictureElement) {
            document.exitPictureInPicture?.().catch(() => {});
        } else {
            v.requestPictureInPicture?.().catch(() => {});
        }
    }, [pipSupported]);

    const handleScrub = (e) => {
        const bar = progressRef.current;
        const v = videoRef.current;
        if (!bar || !v || !v.duration) return;
        const rect = bar.getBoundingClientRect();
        const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        v.currentTime = pct * v.duration;
        setCurrentTime(v.currentTime);
        scheduleHideControls();
    };

    // Keyboard shortcuts
    useEffect(() => {
        if (!enableShortcuts) return;
        const onKeyDown = (e) => {
            const tag = e.target?.tagName?.toLowerCase();
            if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) {
                return;
            }
            if (e.metaKey || e.ctrlKey || e.altKey) return;

            const key = e.key;
            if (key === ' ' || key === 'k' || key === 'K') {
                e.preventDefault();
                togglePlay();
            } else if (key === 'ArrowLeft') {
                e.preventDefault();
                seekBy(-1);
            } else if (key === 'ArrowRight') {
                e.preventDefault();
                seekBy(1);
            } else if (key === ',') {
                e.preventDefault();
                stepFrame(-1);
            } else if (key === '.') {
                e.preventDefault();
                stepFrame(1);
            } else if (key === '1' || key === '2' || key === '3' || key === '4') {
                e.preventDefault();
                setSpeed(SPEEDS[Number(key) - 1]);
            } else if (key === 'l' || key === 'L') {
                e.preventDefault();
                setIsLooping((prev) => !prev);
            } else if (key === 'm' || key === 'M') {
                e.preventDefault();
                setIsMirrored((prev) => !prev);
            } else if (key === 'f' || key === 'F') {
                e.preventDefault();
                toggleFullscreen();
            }
        };

        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [enableShortcuts, togglePlay, seekBy, stepFrame, toggleFullscreen]);

    const updateBuffered = () => {
        const v = videoRef.current;
        if (!v || !v.duration || v.buffered.length === 0) return;
        const end = v.buffered.end(v.buffered.length - 1);
        setBufferedPct(Math.min(100, (end / v.duration) * 100));
    };

    const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

    return (
        <div
            ref={containerRef}
            onMouseMove={scheduleHideControls}
            onMouseLeave={() => isPlaying && setControlsVisible(false)}
            className={`relative bg-black rounded-xl overflow-hidden select-none group aspect-video ${className}`}
        >
            <video
                ref={videoRef}
                src={src}
                poster={poster || undefined}
                muted
                loop={isLooping}
                playsInline
                preload="metadata"
                aria-label={title}
                onClick={togglePlay}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onEnded={() => !isLooping && setIsPlaying(false)}
                onLoadedMetadata={(e) => {
                    setDuration(e.currentTarget.duration || 0);
                    e.currentTarget.playbackRate = speed;
                }}
                onTimeUpdate={(e) => {
                    setCurrentTime(e.currentTarget.currentTime || 0);
                    updateBuffered();
                }}
                onProgress={updateBuffered}
                className={`w-full h-full object-contain cursor-pointer transition-transform duration-200 ${
                    isMirrored ? '-scale-x-100' : ''
                }`}
            />

            {/* Centered play overlay when paused */}
            {!isPlaying && (
                <button
                    type="button"
                    onClick={togglePlay}
                    aria-label="Play demonstration video"
                    className="absolute inset-0 z-10 m-auto w-12 h-12 sm:w-16 sm:h-16 rounded-full bg-purple-600/90 hover:bg-purple-500 text-white flex items-center justify-center shadow-xl shadow-purple-950/50 transition transform hover:scale-105 focus:outline-none focus-visible:ring-4 focus-visible:ring-purple-300"
                >
                    <Play className="w-5 h-5 sm:w-7 sm:h-7 fill-white ml-0.5" />
                </button>
            )}

            {/* Mirror badge indicator */}
            {isMirrored && (
                <span className="absolute top-3 left-3 px-2 py-0.5 rounded-md bg-black/70 text-purple-200 text-[10px] font-bold uppercase tracking-wider border border-purple-500/40 pointer-events-none">
                    Mirrored
                </span>
            )}

            {/* Shortcuts tooltip popover */}
            {showShortcuts && (
                <div
                    role="dialog"
                    aria-label="Keyboard shortcuts"
                    className="absolute bottom-16 right-3 z-20 w-64 rounded-xl bg-slate-950/95 border border-slate-700 p-3 text-[11px] text-slate-200 shadow-2xl space-y-1.5"
                >
                    <div className="font-bold text-purple-300 mb-1">Keyboard Shortcuts</div>
                    <div className="flex justify-between"><span>Play / Pause</span><kbd className="px-1.5 py-0.5 bg-slate-800 rounded">Space / K</kbd></div>
                    <div className="flex justify-between"><span>Seek ±1s</span><kbd className="px-1.5 py-0.5 bg-slate-800 rounded">← / →</kbd></div>
                    <div className="flex justify-between"><span>Frame step</span><kbd className="px-1.5 py-0.5 bg-slate-800 rounded">, / .</kbd></div>
                    <div className="flex justify-between"><span>Speed (0.25x–1x)</span><kbd className="px-1.5 py-0.5 bg-slate-800 rounded">1 – 4</kbd></div>
                    <div className="flex justify-between"><span>Loop</span><kbd className="px-1.5 py-0.5 bg-slate-800 rounded">L</kbd></div>
                    <div className="flex justify-between"><span>Mirror</span><kbd className="px-1.5 py-0.5 bg-slate-800 rounded">M</kbd></div>
                    <div className="flex justify-between"><span>Fullscreen</span><kbd className="px-1.5 py-0.5 bg-slate-800 rounded">F</kbd></div>
                    <div className="flex justify-between"><span>Close modal</span><kbd className="px-1.5 py-0.5 bg-slate-800 rounded">Esc</kbd></div>
                </div>
            )}

            {/* Custom Controls Bar */}
            <div
                className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/65 to-transparent pt-6 pb-2.5 px-3 transition-opacity duration-200 ${
                    controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none focus-within:opacity-100 focus-within:pointer-events-auto'
                }`}
            >
                {/* Scrub bar */}
                <div
                    ref={progressRef}
                    role="slider"
                    tabIndex={0}
                    aria-label="Seek video"
                    aria-valuemin={0}
                    aria-valuemax={Math.round(duration)}
                    aria-valuenow={Math.round(currentTime)}
                    onClick={handleScrub}
                    onKeyDown={(e) => {
                        if (e.key === 'ArrowLeft') { e.preventDefault(); seekBy(-1); }
                        if (e.key === 'ArrowRight') { e.preventDefault(); seekBy(1); }
                    }}
                    className="relative h-2 w-full bg-white/20 rounded-full cursor-pointer mb-2.5 group/bar focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                >
                    <div
                        className="absolute inset-y-0 left-0 bg-white/35 rounded-full pointer-events-none"
                        style={{ width: `${bufferedPct}%` }}
                    />
                    <div
                        className="absolute inset-y-0 left-0 bg-purple-500 rounded-full pointer-events-none"
                        style={{ width: `${progressPct}%` }}
                    />
                </div>

                {/* Control buttons */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-white text-xs">
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={togglePlay}
                            aria-label={isPlaying ? 'Pause' : 'Play'}
                            className="p-1.5 rounded-lg hover:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                        >
                            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-white" />}
                        </button>

                        <button
                            type="button"
                            disabled={isPlaying}
                            onClick={() => stepFrame(-1)}
                            aria-label="Previous frame"
                            title="Previous frame (,)"
                            className="p-1.5 rounded-lg hover:bg-white/15 disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                        >
                            <StepBack className="w-3.5 h-3.5" />
                        </button>
                        <button
                            type="button"
                            disabled={isPlaying}
                            onClick={() => stepFrame(1)}
                            aria-label="Next frame"
                            title="Next frame (.)"
                            className="p-1.5 rounded-lg hover:bg-white/15 disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                        >
                            <StepForward className="w-3.5 h-3.5" />
                        </button>

                        <span className="ml-1 font-mono text-[11px] text-slate-200 tabular-nums">
                            {formatTime(currentTime)} / {formatTime(duration)}
                        </span>
                    </div>

                    <div className="flex items-center gap-1">
                        {/* Speed buttons */}
                        <div className="flex items-center bg-white/10 rounded-lg p-0.5" role="group" aria-label="Playback speed">
                            {SPEEDS.map((s) => (
                                <button
                                    key={s}
                                    type="button"
                                    onClick={() => setSpeed(s)}
                                    aria-label={`Set playback speed to ${s}x`}
                                    aria-pressed={speed === s}
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
                                        speed === s ? 'bg-purple-600 text-white' : 'text-slate-200 hover:bg-white/10'
                                    }`}
                                >
                                    {s}x
                                </button>
                            ))}
                        </div>

                        <button
                            type="button"
                            onClick={() => setIsLooping((p) => !p)}
                            aria-label="Toggle loop"
                            aria-pressed={isLooping}
                            title="Loop (L)"
                            className={`p-1.5 rounded-lg transition focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
                                isLooping ? 'bg-purple-600/80 text-white' : 'text-slate-300 hover:bg-white/15'
                            }`}
                        >
                            <Repeat className="w-3.5 h-3.5" />
                        </button>

                        <button
                            type="button"
                            onClick={() => setIsMirrored((p) => !p)}
                            aria-label="Mirror video horizontally"
                            aria-pressed={isMirrored}
                            title="Mirror horizontally (M)"
                            className={`p-1.5 rounded-lg transition focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
                                isMirrored ? 'bg-purple-600/80 text-white' : 'text-slate-300 hover:bg-white/15'
                            }`}
                        >
                            <FlipHorizontal2 className="w-3.5 h-3.5" />
                        </button>

                        {pipSupported && (
                            <button
                                type="button"
                                onClick={togglePip}
                                aria-label="Picture in picture"
                                title="Picture in picture"
                                className="p-1.5 rounded-lg text-slate-200 hover:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                            >
                                <PictureInPicture2 className="w-3.5 h-3.5" />
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={toggleFullscreen}
                            aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                            title="Fullscreen (F)"
                            className="p-1.5 rounded-lg text-slate-200 hover:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                        >
                            {isFullscreen ? <Minimize className="w-3.5 h-3.5" /> : <Maximize className="w-3.5 h-3.5" />}
                        </button>

                        <button
                            type="button"
                            onClick={() => setShowShortcuts((p) => !p)}
                            aria-label="Keyboard shortcuts help"
                            aria-expanded={showShortcuts}
                            title="Keyboard shortcuts"
                            className={`p-1.5 rounded-lg transition focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
                                showShortcuts ? 'bg-purple-600/80 text-white' : 'text-slate-300 hover:bg-white/15'
                            }`}
                        >
                            <HelpCircle className="w-3.5 h-3.5" />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
