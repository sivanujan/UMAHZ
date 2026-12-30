import React, { useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';

const VIEWS = [
    { key: 'front', label: 'Front', image: '/images/body-map/body-front.webp', leftMarker: 'R', rightMarker: 'L' },
    { key: 'back', label: 'Back', image: '/images/body-map/body-back.webp', leftMarker: 'L', rightMarker: 'R' },
    { key: 'left', label: 'Left side', image: '/images/body-map/body-left.webp', leftMarker: null, rightMarker: null },
    { key: 'right', label: 'Right side', image: '/images/body-map/body-right.webp', leftMarker: null, rightMarker: null },
];

const VALID_VIEW_KEYS = new Set(VIEWS.map((v) => v.key));
const MAX_POINTS = 30;
const MAX_NOTE_LENGTH = 200;

function isValidCoord(val) {
    if (val === null || val === undefined || val === '' || typeof val === 'boolean') return false;
    const num = Number(val);
    return Number.isFinite(num) && num >= 0 && num <= 100;
}

function normalizePoints(rawPoints) {
    if (!Array.isArray(rawPoints)) return [];
    const valid = [];
    for (let i = 0; i < rawPoints.length; i++) {
        const p = rawPoints[i];
        if (!p || typeof p !== 'object') continue;
        if (!VALID_VIEW_KEYS.has(p.view)) continue;
        if (!isValidCoord(p.x) || !isValidCoord(p.y)) continue;
        valid.push({
            id: typeof p.id === 'string' && p.id.length > 0 ? p.id : `pt_${i}_${p.view}`,
            view: p.view,
            x: Math.round(Number(p.x) * 10) / 10,
            y: Math.round(Number(p.y) * 10) / 10,
            note: typeof p.note === 'string' ? p.note.slice(0, MAX_NOTE_LENGTH) : '',
        });
    }
    return valid;
}

function generatePointId() {
    return `pt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function viewLabelFor(viewKey) {
    return VIEWS.find((v) => v.key === viewKey)?.label || viewKey;
}

export function hasValidBodyMapPoints(rawPoints) {
    return normalizePoints(rawPoints).length > 0;
}

export default function BodyMap({ points, onChange, readOnly = false }) {
    const normalized = normalizePoints(points);
    const [limitMessage, setLimitMessage] = useState(false);
    const noteInputRefs = useRef({});

    if (readOnly && normalized.length === 0) {
        return null;
    }

    const numberedPoints = normalized.map((pt, idx) => ({
        ...pt,
        number: idx + 1,
    }));

    const handleViewClick = (viewKey, e) => {
        if (readOnly || !onChange) return;

        if (normalized.length >= MAX_POINTS) {
            setLimitMessage(true);
            return;
        }
        setLimitMessage(false);

        const rect = e.currentTarget.getBoundingClientRect();
        if (!rect.width || !rect.height) return;

        const rawX = ((e.clientX - rect.left) / rect.width) * 100;
        const rawY = ((e.clientY - rect.top) / rect.height) * 100;
        const x = Math.min(100, Math.max(0, Math.round(rawX * 10) / 10));
        const y = Math.min(100, Math.max(0, Math.round(rawY * 10) / 10));

        const nextPoint = {
            id: generatePointId(),
            view: viewKey,
            x,
            y,
            note: '',
        };

        onChange([...normalized, nextPoint]);
    };

    const handlePointClick = (pt, e) => {
        e.stopPropagation();
        if (readOnly) return;
        const input = noteInputRefs.current[pt.id];
        if (input) {
            input.focus();
        }
    };

    const handleNoteChange = (id, value) => {
        if (readOnly || !onChange) return;
        const clipped = value.slice(0, MAX_NOTE_LENGTH);
        onChange(normalized.map((pt) => (pt.id === id ? { ...pt, note: clipped } : pt)));
    };

    const handleRemove = (id) => {
        if (readOnly || !onChange) return;
        setLimitMessage(false);
        onChange(normalized.filter((pt) => pt.id !== id));
    };

    return (
        <div
            className={`print-avoid-break ${
                readOnly
                    ? 'space-y-4'
                    : 'pt-4 mt-4 border-t border-slate-100 dark:border-slate-800 space-y-4'
            }`}
            data-testid="body-map"
        >
            <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 print:text-slate-900">
                    Body Diagram
                </h3>
                {!readOnly && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Tap the body to mark a point.
                    </p>
                )}
            </div>

            {!readOnly && (limitMessage || normalized.length >= MAX_POINTS) && (
                <p
                    role="status"
                    className="text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl px-3 py-2"
                >
                    You can mark up to 30 points.
                </p>
            )}

            {/* 4 views: 2x2 on phone, 4 across on wide screen & print */}
            <div className="grid grid-cols-2 md:grid-cols-4 print:grid-cols-4 gap-3">
                {VIEWS.map((view) => {
                    const viewPoints = numberedPoints.filter((pt) => pt.view === view.key);
                    return (
                        <div key={view.key} className="flex flex-col items-center space-y-1.5">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 print:text-slate-800">
                                {view.label}
                            </span>

                            {/* White panel in dark mode too; exact 800/1536 aspect ratio with no padding */}
                            <div
                                className={`relative w-full bg-white rounded-xl border border-slate-200 dark:border-slate-700 print:border-slate-300 overflow-hidden ${
                                    readOnly ? '' : 'cursor-crosshair'
                                }`}
                                style={{ aspectRatio: '800 / 1536' }}
                                onClick={(e) => handleViewClick(view.key, e)}
                                data-testid={`body-map-view-${view.key}`}
                            >
                                <img
                                    src={view.image}
                                    alt={`${view.label} body diagram`}
                                    draggable={false}
                                    className="w-full h-full block select-none pointer-events-none"
                                />

                                {view.leftMarker && (
                                    <span
                                        aria-hidden="true"
                                        className="absolute left-1.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-indigo-700 select-none pointer-events-none"
                                    >
                                        {view.leftMarker}
                                    </span>
                                )}
                                {view.rightMarker && (
                                    <span
                                        aria-hidden="true"
                                        className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-indigo-700 select-none pointer-events-none"
                                    >
                                        {view.rightMarker}
                                    </span>
                                )}

                                {viewPoints.map((pt) => (
                                    <button
                                        key={pt.id}
                                        type="button"
                                        aria-label={`Point ${pt.number}, ${view.key}`}
                                        onClick={(e) => handlePointClick(pt, e)}
                                        style={{
                                            left: `${pt.x}%`,
                                            top: `${pt.y}%`,
                                            transform: 'translate(-50%, -50%)',
                                            printColorAdjust: 'exact',
                                            WebkitPrintColorAdjust: 'exact',
                                        }}
                                        className="absolute z-10 w-6 h-6 rounded-full bg-rose-600 text-white text-[11px] font-bold flex items-center justify-center border-2 border-white shadow-md hover:scale-110 focus:outline-none focus:ring-2 focus:ring-violet-500 transition-transform"
                                    >
                                        {pt.number}
                                    </button>
                                ))}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Points list */}
            {numberedPoints.length > 0 && (
                <div className="space-y-2 pt-1">
                    {numberedPoints.map((pt) => {
                        const inputId = `body-map-note-${pt.id}`;
                        const vLabel = viewLabelFor(pt.view);

                        if (readOnly) {
                            return (
                                <div
                                    key={pt.id}
                                    className="flex items-start gap-2.5 px-3 py-2 rounded-xl border border-slate-100 dark:border-slate-800 print:border-slate-200 bg-slate-50/70 dark:bg-slate-950/40 print:bg-slate-50 text-xs"
                                >
                                    <span
                                        style={{
                                            printColorAdjust: 'exact',
                                            WebkitPrintColorAdjust: 'exact',
                                        }}
                                        className="w-6 h-6 shrink-0 rounded-full bg-rose-600 text-white text-[11px] font-bold flex items-center justify-center"
                                    >
                                        {pt.number}
                                    </span>
                                    <span className="font-semibold text-slate-700 dark:text-slate-300 print:text-slate-800 shrink-0 pt-0.5">
                                        {vLabel}:
                                    </span>
                                    <span className="text-slate-800 dark:text-slate-200 print:text-slate-900 pt-0.5 break-words">
                                        {pt.note ? pt.note : <span className="text-slate-400 italic">No note</span>}
                                    </span>
                                </div>
                            );
                        }

                        return (
                            <div
                                key={pt.id}
                                className="flex items-center gap-2.5 p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50"
                            >
                                <span className="w-6 h-6 shrink-0 rounded-full bg-rose-600 text-white text-[11px] font-bold flex items-center justify-center">
                                    {pt.number}
                                </span>
                                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 w-20 shrink-0">
                                    {vLabel}
                                </span>
                                <label htmlFor={inputId} className="sr-only">
                                    Note for point {pt.number} ({vLabel})
                                </label>
                                <input
                                    id={inputId}
                                    ref={(el) => {
                                        if (el) {
                                            noteInputRefs.current[pt.id] = el;
                                        } else {
                                            delete noteInputRefs.current[pt.id];
                                        }
                                    }}
                                    type="text"
                                    maxLength={MAX_NOTE_LENGTH}
                                    value={pt.note}
                                    onChange={(e) => handleNoteChange(pt.id, e.target.value)}
                                    placeholder="e.g. sharp pain, numbness"
                                    className="flex-1 min-w-0 px-3 py-1.5 rounded-lg text-xs border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-500"
                                />
                                <button
                                    type="button"
                                    onClick={() => handleRemove(pt.id)}
                                    aria-label={`Remove point ${pt.number}`}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition shrink-0"
                                >
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
