import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Play,
    Pause,
    ChevronLeft,
    ChevronRight,
    Download,
    Maximize2,
    X,
    Activity,
    Volume2,
    VolumeX,
} from 'lucide-react';
import './TestGuide.css';

const STEP_DURATION_MS = 3500;
const FINDING_DURATION_MS = 5000;
const VOICE_ADVANCE_PAUSE_MS = 600;
const VOICE_START_WATCHDOG_MS = 1200;
const VOICE_STORAGE_KEY = 'umahz_test_guide_voice_v2';
const AUDIO_BASE_PATH = '/test/umahz-clinical-tests/audio';
const PREFERRED_LANGS = ['en-ca', 'en-us', 'en-gb'];
const PREFERRED_VOICE_NAMES = [
    'natural',
    'microsoft aria',
    'microsoft jenny',
    'samantha',
    'microsoft zira',
    'microsoft david',
    'google',
];

const isSpeechSupported = () =>
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined';

const readVoicePreference = () => {
    try {
        // Default to ON (true) unless the user explicitly turned voice off
        return window.localStorage?.getItem(VOICE_STORAGE_KEY) !== 'false';
    } catch {
        return true;
    }
};

const writeVoicePreference = (enabled) => {
    try {
        window.localStorage?.setItem(VOICE_STORAGE_KEY, enabled ? 'true' : 'false');
    } catch {
        // Ignore storage errors (private browsing / restricted storage)
    }
};

/**
 * Resolve pre-generated neural MP3 URL for UMAHZ library tests, or null for custom clinic tests.
 */
const getPreGeneratedAudioUrl = (test, slideOrStepIndex) => {
    if (!test) return null;
    const rawImage = String(test.image_path || test.image_url || '');
    const match = rawImage.match(/test\/umahz-clinical-tests\/images\/\d+-([a-z0-9-]+)\.(?:webp|jpg|png)/i);
    const slug = match ? match[1].toLowerCase() : (rawImage.includes('umahz-clinical-tests') && test.slug ? test.slug : null);
    if (!slug) return null;
    if (typeof slideOrStepIndex === 'number') {
        return `${AUDIO_BASE_PATH}/${slug}/step-${slideOrStepIndex + 1}.mp3`;
    }
    if (!slideOrStepIndex) return null;
    if (slideOrStepIndex.kind === 'positive') {
        return `${AUDIO_BASE_PATH}/${slug}/positive.mp3`;
    }
    if (slideOrStepIndex.kind === 'negative') {
        return `${AUDIO_BASE_PATH}/${slug}/negative.mp3`;
    }
    return `${AUDIO_BASE_PATH}/${slug}/step-${slideOrStepIndex.stepIndex + 1}.mp3`;
};

const pickEnglishVoice = (voices, excludedVoiceUris = new Set(), requireLocal = false) => {
    if (!Array.isArray(voices) || voices.length === 0) return null;

    let candidates = voices.filter(
        (v) =>
            (v.lang || '').toLowerCase().startsWith('en') &&
            !excludedVoiceUris.has(v.voiceURI || v.name)
    );

    if (requireLocal) {
        const localOnly = candidates.filter((v) => v.localService);
        if (localOnly.length > 0) {
            candidates = localOnly;
        }
    }

    if (candidates.length === 0) return null;

    const scoreVoice = (voice) => {
        const lang = (voice.lang || '').toLowerCase();
        const name = (voice.name || '').toLowerCase();
        const langIdx = PREFERRED_LANGS.indexOf(lang);
        const langScore = langIdx !== -1 ? (PREFERRED_LANGS.length - langIdx) * 10 : 1;
        const kwIdx = PREFERRED_VOICE_NAMES.findIndex((kw) => name.includes(kw));
        const nameBonus = kwIdx !== -1 ? (PREFERRED_VOICE_NAMES.length - kwIdx) * 20 : 0;
        const localBonus = voice.localService ? 150 : 0;
        const defaultBonus = voice.default ? 5 : 0;
        return langScore + nameBonus + localBonus + defaultBonus;
    };

    return [...candidates].sort((a, b) => scoreVoice(b) - scoreVoice(a))[0];
};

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
    const slides = useMemo(() => {
        const items = steps.map((text, idx) => ({
            kind: 'step',
            stepIndex: idx,
            text,
        }));
        const positive = String(test?.positive_finding || test?.positive || '').trim();
        const negative = String(test?.negative_finding || test?.negative || '').trim();
        if (positive) {
            items.push({
                kind: 'positive',
                text: positive,
                speakText: `Positive test: ${positive}`,
            });
        }
        if (negative) {
            items.push({
                kind: 'negative',
                text: negative,
                speakText: `Normal finding: ${negative}`,
            });
        }
        return items;
    }, [steps, test?.positive_finding, test?.positive, test?.negative_finding, test?.negative]);
    const hotspots = useMemo(
        () => (Array.isArray(test?.hotspots) ? test.hotspots : []),
        [test?.hotspots]
    );

    const speechSupported = useMemo(() => isSpeechSupported(), []);
    const hasNeuralAudio = useMemo(() => Boolean(getPreGeneratedAudioUrl(test, 0)), [test]);
    const canNarrate = hasNeuralAudio || speechSupported;

    const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
    const [internalStep, setInternalStep] = useState(0);
    const [internalPlaying, setInternalPlaying] = useState(true);
    const [posterOpen, setPosterOpen] = useState(false);
    const [voiceEnabled, setVoiceEnabled] = useState(() => readVoicePreference());
    const [isSpeaking, setIsSpeaking] = useState(false);
    const [voices, setVoices] = useState([]);

    const step = activeStep !== undefined ? activeStep : internalStep;
    const playing = isPlaying !== undefined ? isPlaying : internalPlaying;

    const audioRef = useRef(null);
    const failedAudioUrlsRef = useRef(new Set());
    const utteranceRef = useRef(null);
    const speechTokenRef = useRef(0);
    const advanceTimerRef = useRef(null);
    const safetyTimerRef = useRef(null);
    const startWatchdogRef = useRef(null);
    const speakDelayTimerRef = useRef(null);
    const failedVoicesRef = useRef(new Set());

    const stepRef = useRef(step);
    const playingRef = useRef(playing);
    const voiceEnabledRef = useRef(voiceEnabled);
    const voicesRef = useRef(voices);
    const slidesRef = useRef(slides);
    const testRef = useRef(test);

    stepRef.current = step;
    playingRef.current = playing;
    voiceEnabledRef.current = voiceEnabled;
    voicesRef.current = voices;
    slidesRef.current = slides;
    testRef.current = test;

    const setStep = useCallback(
        (updater) => {
            const next = typeof updater === 'function' ? updater(stepRef.current) : updater;
            stepRef.current = next;
            if (onStepChange) {
                onStepChange(next);
            } else {
                setInternalStep(next);
            }
        },
        [onStepChange]
    );

    const setPlaying = useCallback(
        (updater) => {
            const next = typeof updater === 'function' ? updater(playingRef.current) : updater;
            playingRef.current = next;
            if (onPlayingChange) {
                onPlayingChange(next);
            } else {
                setInternalPlaying(next);
            }
        },
        [onPlayingChange]
    );

    const clearSpeechTimers = useCallback(() => {
        if (advanceTimerRef.current) {
            clearTimeout(advanceTimerRef.current);
            advanceTimerRef.current = null;
        }
        if (safetyTimerRef.current) {
            clearTimeout(safetyTimerRef.current);
            safetyTimerRef.current = null;
        }
        if (startWatchdogRef.current) {
            clearTimeout(startWatchdogRef.current);
            startWatchdogRef.current = null;
        }
        if (speakDelayTimerRef.current) {
            clearTimeout(speakDelayTimerRef.current);
            speakDelayTimerRef.current = null;
        }
    }, []);

    const stopSpeech = useCallback(() => {
        speechTokenRef.current += 1;
        clearSpeechTimers();

        if (audioRef.current) {
            try {
                audioRef.current.onended = null;
                audioRef.current.onerror = null;
                audioRef.current.onplay = null;
                audioRef.current.pause();
                audioRef.current.currentTime = 0;
            } catch {
                // Ignore audio cleanup errors
            }
            audioRef.current = null;
        }

        utteranceRef.current = null;
        if (typeof window !== 'undefined') {
            window.__umahzActiveUtterance = null;
        }
        setIsSpeaking(false);

        if (speechSupported) {
            try {
                const synth = window.speechSynthesis;
                if (synth.speaking || synth.pending || synth.paused) {
                    synth.cancel();
                }
            } catch {
                // Ignore synthesis cancel errors
            }
        }
    }, [clearSpeechTimers, speechSupported]);

    // Load available Web Speech voices (used as fallback for custom clinic tests without MP3s)
    useEffect(() => {
        if (!speechSupported) return;
        const synth = window.speechSynthesis;
        const loadVoices = () => {
            try {
                const list = synth.getVoices();
                if (list && list.length > 0) {
                    voicesRef.current = list;
                    setVoices(list);
                }
            } catch {
                // Ignore getVoices errors
            }
        };

        loadVoices();
        synth.addEventListener?.('voiceschanged', loadVoices);
        return () => {
            synth.removeEventListener?.('voiceschanged', loadVoices);
        };
    }, [speechSupported]);

    const speakStep = useCallback(
        (stepIndex, options = {}) => {
            const { forceWebSpeech = false, forceLocal = false, useDefaultVoice = false } = options;
            const currentTest = testRef.current;
            const currentSlides = slidesRef.current;

            if (!currentTest || currentSlides.length === 0) return;

            const idx = ((stepIndex % currentSlides.length) + currentSlides.length) % currentSlides.length;
            const slide = currentSlides[idx];
            if (!slide || !slide.text) return;

            const fallbackDelayMs = slide.kind !== 'step' ? FINDING_DURATION_MS : STEP_DURATION_MS;

            // Helper to advance after clip/utterance completes
            const scheduleNextStep = (token, delayMs = VOICE_ADVANCE_PAUSE_MS) => {
                if (speechTokenRef.current !== token) return;
                clearSpeechTimers();
                setIsSpeaking(false);

                if (
                    playingRef.current &&
                    voiceEnabledRef.current &&
                    slidesRef.current.length > 1
                ) {
                    const nextIdx = (idx + 1) % slidesRef.current.length;
                    advanceTimerRef.current = setTimeout(() => {
                        if (
                            speechTokenRef.current !== token ||
                            !playingRef.current ||
                            !voiceEnabledRef.current
                        ) {
                            return;
                        }
                        setStep(nextIdx);
                        speakStep(nextIdx);
                    }, delayMs);
                }
            };

            // 1. Try pre-generated Neural MP3 first (unless explicitly falling back to Web Speech)
            const mp3Url = !forceWebSpeech ? getPreGeneratedAudioUrl(currentTest, slide) : null;
            if (mp3Url && typeof window !== 'undefined' && !failedAudioUrlsRef.current.has(mp3Url)) {
                stopSpeech();
                const token = ++speechTokenRef.current;

                try {
                    const audio = new window.Audio(mp3Url);
                    audio.preload = 'auto';
                    audioRef.current = audio;

                    audio.onplay = () => {
                        if (speechTokenRef.current !== token) return;
                        setIsSpeaking(true);

                        // Warm browser cache for the next slide's MP3 so transition is instant
                        if (slidesRef.current.length > 1) {
                            const nextSlide = slidesRef.current[(idx + 1) % slidesRef.current.length];
                            const nextUrl = nextSlide
                                ? getPreGeneratedAudioUrl(currentTest, nextSlide)
                                : null;
                            if (nextUrl) {
                                const prefetch = new window.Audio();
                                prefetch.preload = 'auto';
                                prefetch.src = nextUrl;
                            }
                        }
                    };

                    audio.onended = () => {
                        if (speechTokenRef.current !== token) return;
                        audioRef.current = null;
                        scheduleNextStep(token, VOICE_ADVANCE_PAUSE_MS);
                    };

                    audio.onerror = () => {
                        if (speechTokenRef.current !== token) return;
                        failedAudioUrlsRef.current.add(mp3Url);
                        audioRef.current = null;
                        setIsSpeaking(false);
                        if (speechSupported) {
                            speakStep(idx, { forceWebSpeech: true });
                        } else {
                            scheduleNextStep(token, fallbackDelayMs);
                        }
                    };

                    const playPromise = audio.play();
                    if (playPromise && typeof playPromise.catch === 'function') {
                        playPromise.catch((err) => {
                            if (speechTokenRef.current !== token) return;
                            audioRef.current = null;
                            setIsSpeaking(false);

                            // Browser blocked autoplay on cold deep-link open with no user click yet
                            if (err?.name === 'NotAllowedError') {
                                scheduleNextStep(token, fallbackDelayMs);
                                return;
                            }

                            failedAudioUrlsRef.current.add(mp3Url);
                            if (speechSupported) {
                                speakStep(idx, { forceWebSpeech: true });
                            } else {
                                scheduleNextStep(token, fallbackDelayMs);
                            }
                        });
                    }
                    return;
                } catch {
                    failedAudioUrlsRef.current.add(mp3Url);
                }
            }

            // 2. Fallback / Finding Slides: Browser Web Speech API
            if (!speechSupported) return;

            const synth = window.speechSynthesis;
            const wasBusy = Boolean(synth.speaking || synth.pending || synth.paused);

            stopSpeech();

            const fullText =
                slide.kind === 'step'
                    ? `${slide.stepIndex === 0 ? `${currentTest.name}. Step 1.` : `Step ${slide.stepIndex + 1}.`} ${slide.text}`
                    : slide.speakText;
            const token = ++speechTokenRef.current;

            let availableVoices = voicesRef.current;
            if (!availableVoices || availableVoices.length === 0) {
                try {
                    availableVoices = synth.getVoices() || [];
                    if (availableVoices.length > 0) {
                        voicesRef.current = availableVoices;
                    }
                } catch {
                    availableVoices = [];
                }
            }

            const selectedVoice = useDefaultVoice
                ? null
                : pickEnglishVoice(availableVoices, failedVoicesRef.current, forceLocal);

            const launchUtterance = () => {
                if (speechTokenRef.current !== token) return;

                const utterance = new window.SpeechSynthesisUtterance(fullText);
                if (selectedVoice) {
                    utterance.voice = selectedVoice;
                    utterance.lang = selectedVoice.lang || 'en-US';
                } else {
                    utterance.lang = 'en-US';
                }
                utterance.rate = 0.95;
                utterance.pitch = 1;
                utterance.volume = 1;

                let hasStarted = false;

                const retryWithFallbackVoice = () => {
                    if (selectedVoice) {
                        failedVoicesRef.current.add(selectedVoice.voiceURI || selectedVoice.name);
                        speakStep(idx, { forceWebSpeech: true, forceLocal: true });
                    } else if (!useDefaultVoice) {
                        speakStep(idx, { forceWebSpeech: true, useDefaultVoice: true });
                    } else {
                        scheduleNextStep(token, fallbackDelayMs);
                    }
                };

                utterance.onstart = () => {
                    if (speechTokenRef.current !== token) return;
                    hasStarted = true;
                    if (startWatchdogRef.current) {
                        clearTimeout(startWatchdogRef.current);
                        startWatchdogRef.current = null;
                    }
                    setIsSpeaking(true);
                };

                utterance.onend = () => {
                    if (speechTokenRef.current !== token) return;
                    utteranceRef.current = null;
                    window.__umahzActiveUtterance = null;
                    scheduleNextStep(token, VOICE_ADVANCE_PAUSE_MS);
                };

                utterance.onerror = (event) => {
                    if (speechTokenRef.current !== token) return;
                    if (event?.error === 'canceled' || event?.error === 'interrupted') {
                        return;
                    }
                    clearSpeechTimers();
                    utteranceRef.current = null;
                    window.__umahzActiveUtterance = null;
                    setIsSpeaking(false);

                    if (event?.error === 'not-allowed') {
                        scheduleNextStep(token, fallbackDelayMs);
                        return;
                    }

                    retryWithFallbackVoice();
                };

                utteranceRef.current = utterance;
                window.__umahzActiveUtterance = utterance;
                setIsSpeaking(true);

                startWatchdogRef.current = setTimeout(() => {
                    if (speechTokenRef.current !== token || hasStarted) return;
                    try {
                        synth.cancel();
                    } catch {
                        // Ignore
                    }
                    retryWithFallbackVoice();
                }, VOICE_START_WATCHDOG_MS);

                const wordCount = fullText.trim().split(/\s+/).filter(Boolean).length;
                const safetyMs = wordCount * 600 + 3000;
                safetyTimerRef.current = setTimeout(() => {
                    if (speechTokenRef.current !== token) return;
                    try {
                        if (synth.speaking || synth.pending) {
                            synth.cancel();
                        }
                    } catch {
                        // Ignore
                    }
                    scheduleNextStep(token, VOICE_ADVANCE_PAUSE_MS);
                }, safetyMs);

                try {
                    if (synth.paused) {
                        synth.resume();
                    }
                    synth.speak(utterance);
                    if (synth.paused) {
                        synth.resume();
                    }
                } catch {
                    stopSpeech();
                }
            };

            if (wasBusy) {
                speakDelayTimerRef.current = setTimeout(launchUtterance, 60);
            } else {
                launchUtterance();
            }
        },
        [speechSupported, clearSpeechTimers, setStep, stopSpeech]
    );

    const speakStepRef = useRef(speakStep);
    const stopSpeechRef = useRef(stopSpeech);
    speakStepRef.current = speakStep;
    stopSpeechRef.current = stopSpeech;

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
    }, [setPlaying]);

    // Auto-speak Step 1 immediately when a test opens (or changes via Prev/Next), and cancel on close/unmount
    useEffect(() => {
        stopSpeechRef.current();
        setInternalStep(0);
        setPosterOpen(false);

        if (canNarrate && voiceEnabledRef.current && playingRef.current) {
            speakStepRef.current(0);
        }

        return () => {
            stopSpeechRef.current();
        };
    }, [test?.id, canNarrate]);

    // Cancel speech if user pauses (including clicking a step in the right panel)
    useEffect(() => {
        if (!playing) {
            stopSpeech();
        }
    }, [playing, stopSpeech]);

    // Cancel speech when leaving the page
    useEffect(() => {
        if (typeof window === 'undefined') return;
        const onLeave = () => stopSpeech();
        window.addEventListener('pagehide', onLeave);
        window.addEventListener('beforeunload', onLeave);
        return () => {
            window.removeEventListener('pagehide', onLeave);
            window.removeEventListener('beforeunload', onLeave);
        };
    }, [stopSpeech]);

    const safeStep = slides.length > 0 ? ((step % slides.length) + slides.length) % slides.length : 0;
    const activeSlide = slides[safeStep] || null;

    // Fixed auto-advance timer (3.5s for steps, 5s for findings) ONLY when voice is OFF (or narration is unavailable)
    useEffect(() => {
        if (!playing || prefersReducedMotion || slides.length <= 1) return;
        if (voiceEnabled && canNarrate) return;

        const duration =
            activeSlide && activeSlide.kind !== 'step'
                ? FINDING_DURATION_MS
                : STEP_DURATION_MS;

        const timer = setTimeout(() => {
            setStep((s) => (s + 1) % slides.length);
        }, duration);
        return () => clearTimeout(timer);
    }, [safeStep, activeSlide, playing, prefersReducedMotion, slides.length, setStep, voiceEnabled, canNarrate]);

    const goPrev = useCallback(() => {
        if (slides.length === 0) return;
        stopSpeech();
        const prevIdx = (stepRef.current - 1 + slides.length) % slides.length;
        setStep(prevIdx);
        if (playingRef.current && voiceEnabledRef.current) {
            speakStep(prevIdx);
        }
    }, [slides.length, setStep, stopSpeech, speakStep]);

    const goNext = useCallback(() => {
        if (slides.length === 0) return;
        stopSpeech();
        const nextIdx = (stepRef.current + 1) % slides.length;
        setStep(nextIdx);
        if (playingRef.current && voiceEnabledRef.current) {
            speakStep(nextIdx);
        }
    }, [slides.length, setStep, stopSpeech, speakStep]);

    // Left / Right arrow keys change steps while guide is open
    useEffect(() => {
        if (!test || posterOpen) return;
        const onKeyDown = (e) => {
            const tag = e.target?.tagName?.toLowerCase();
            if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
            if (e.key === 'ArrowLeft') {
                e.preventDefault();
                goPrev();
            } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                goNext();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [test, posterOpen, goPrev, goNext]);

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

    const activeHotspots =
        activeSlide?.kind === 'step'
            ? hotspots.filter((h) => Number(h?.step) === activeSlide.stepIndex + 1)
            : [];

    const handlePlayPauseClick = () => {
        if (playing) {
            stopSpeech();
            setPlaying(false);
        } else {
            setPlaying(true);
            if (canNarrate && voiceEnabledRef.current) {
                speakStep(safeStep);
            }
        }
    };

    const handleVoiceToggleClick = () => {
        const next = !voiceEnabled;
        voiceEnabledRef.current = next;
        setVoiceEnabled(next);
        writeVoicePreference(next);

        if (!next) {
            stopSpeech();
            return;
        }

        if (canNarrate) {
            if (!playingRef.current) {
                setPlaying(true);
            }
            speakStep(safeStep);
        }
    };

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

                {/* Slide-up Step / Finding Caption */}
                {activeSlide && (
                    <div
                        key={prefersReducedMotion ? 'caption-static' : `caption-${test.id}-${safeStep}`}
                        aria-live="polite"
                        className={`absolute left-2.5 right-2.5 bottom-2.5 sm:left-4 sm:right-4 sm:bottom-4 bg-white/95 backdrop-blur-sm rounded-xl px-3 py-2.5 sm:px-4 sm:py-3 flex items-center gap-2.5 sm:gap-3 shadow-lg border ${
                            activeSlide.kind === 'positive'
                                ? 'border-[#DB2777]/35'
                                : activeSlide.kind === 'negative'
                                  ? 'border-[#0D9488]/35'
                                  : 'border-[#5B2EFF]/20'
                        } ${prefersReducedMotion ? '' : 'umahz-slide-up'}`}
                    >
                        <span
                            className={`shrink-0 w-7 h-7 sm:w-8 sm:h-8 rounded-full text-white font-bold text-xs sm:text-sm grid place-items-center shadow-xs ${
                                activeSlide.kind === 'positive'
                                    ? 'bg-[#DB2777]'
                                    : activeSlide.kind === 'negative'
                                      ? 'bg-[#0D9488]'
                                      : 'bg-[#5B2EFF]'
                            }`}
                        >
                            {activeSlide.kind === 'positive'
                                ? '+'
                                : activeSlide.kind === 'negative'
                                  ? '✓'
                                  : activeSlide.stepIndex + 1}
                        </span>
                        {isSpeaking && (
                            <span
                                className={`umahz-sound-wave shrink-0 inline-flex items-end gap-[2px] h-3.5 ${
                                    activeSlide.kind === 'positive'
                                        ? 'umahz-sound-wave--positive'
                                        : activeSlide.kind === 'negative'
                                          ? 'umahz-sound-wave--negative'
                                          : ''
                                }`}
                                aria-hidden="true"
                            >
                                <span />
                                <span />
                                <span />
                            </span>
                        )}
                        <p className="text-xs sm:text-sm font-medium text-[#1E0B3C] leading-snug">
                            {activeSlide.kind === 'positive' && (
                                <span className="font-bold text-[#DB2777]">Positive test: </span>
                            )}
                            {activeSlide.kind === 'negative' && (
                                <span className="font-bold text-[#0D9488]">Normal finding: </span>
                            )}
                            {activeSlide.text}
                        </p>
                    </div>
                )}
            </div>

            {/* Dark-theme Playback Controls + Voice Toggle + Poster Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
                {slides.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <button
                            type="button"
                            onClick={goPrev}
                            aria-label="Previous step"
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800 hover:bg-[#5B2EFF] text-slate-200 hover:text-white border border-slate-700 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B2EFF]"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </button>

                        {slides.length > 1 && (
                            <button
                                type="button"
                                onClick={handlePlayPauseClick}
                                aria-label={playing ? 'Pause guide' : 'Play guide'}
                                className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg bg-[#5B2EFF] hover:bg-[#8200db] text-white text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B2EFF]"
                            >
                                {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                                <span>{playing ? 'Pause' : 'Play'}</span>
                            </button>
                        )}

                        {canNarrate && (
                            <button
                                type="button"
                                onClick={handleVoiceToggleClick}
                                title="Read steps aloud"
                                aria-label="Read steps aloud"
                                aria-pressed={voiceEnabled}
                                className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg border text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B2EFF] ${
                                    voiceEnabled
                                        ? 'bg-[#5B2EFF] text-white border-[#5B2EFF]'
                                        : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                                }`}
                            >
                                {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                                <span>{voiceEnabled ? 'Voice On' : 'Voice'}</span>
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={goNext}
                            aria-label="Next step"
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800 hover:bg-[#5B2EFF] text-slate-200 hover:text-white border border-slate-700 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B2EFF]"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>

                        {/* Progress Dots (Steps + Positive + Normal) */}
                        <div className="flex items-center gap-1.5 ml-1" role="tablist" aria-label="Step progress">
                            {slides.map((slideItem, i) => {
                                const isActive = i === safeStep;
                                const isPositive = slideItem.kind === 'positive';
                                const isNegative = slideItem.kind === 'negative';

                                const dotLabel = isPositive
                                    ? 'Go to positive finding'
                                    : isNegative
                                      ? 'Go to normal finding'
                                      : `Go to step ${i + 1}`;

                                const dotClass = isPositive
                                    ? isActive
                                        ? 'w-6 bg-[#DB2777]'
                                        : 'w-2 bg-[#DB2777]/45 hover:bg-[#DB2777]/80'
                                    : isNegative
                                      ? isActive
                                          ? 'w-6 bg-[#0D9488]'
                                          : 'w-2 bg-[#0D9488]/45 hover:bg-[#0D9488]/80'
                                      : isActive
                                        ? 'w-6 bg-[#5B2EFF]'
                                        : 'w-2 bg-slate-700 hover:bg-slate-500';

                                const focusRingClass = isPositive
                                    ? 'focus-visible:ring-[#DB2777]'
                                    : isNegative
                                      ? 'focus-visible:ring-[#0D9488]'
                                      : 'focus-visible:ring-[#5B2EFF]';

                                return (
                                    <button
                                        key={isPositive ? 'positive' : isNegative ? 'negative' : `step-${i}`}
                                        type="button"
                                        role="tab"
                                        aria-selected={isActive}
                                        aria-label={dotLabel}
                                        title={
                                            isPositive
                                                ? 'Positive test'
                                                : isNegative
                                                  ? 'Normal finding'
                                                  : `Step ${i + 1}`
                                        }
                                        onClick={() => {
                                            stopSpeech();
                                            setStep(i);
                                            setPlaying(false);
                                        }}
                                        className={`h-2 rounded-full transition-all duration-300 focus:outline-none focus-visible:ring-2 ${focusRingClass} ${dotClass}`}
                                    />
                                );
                            })}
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
