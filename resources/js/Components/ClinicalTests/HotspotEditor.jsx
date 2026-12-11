import React, { useRef, useState } from 'react';
import { Trash2, Crosshair } from 'lucide-react';

export default function HotspotEditor({
    imageUrl,
    steps = [],
    hotspots = [],
    onChange,
}) {
    const stageRef = useRef(null);
    const stepCount = Math.max(steps.length, 4);

    const [selectedStep, setSelectedStep] = useState(1);
    const [spotType, setSpotType] = useState('pulse');
    const [angle, setAngle] = useState(0);
    const [label, setLabel] = useState('');

    const handleStageClick = (e) => {
        const el = stageRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const x = Number((((e.clientX - rect.left) / rect.width) * 100).toFixed(1));
        const y = Number((((e.clientY - rect.top) / rect.height) * 100).toFixed(1));

        const next = [
            ...hotspots,
            {
                step: selectedStep,
                x: Math.max(0, Math.min(100, x)),
                y: Math.max(0, Math.min(100, y)),
                type: spotType,
                angle: spotType === 'arrow' ? Number(angle) : 0,
                label: label.trim() || undefined,
            },
        ];

        onChange(next);
        setLabel('');
    };

    const removeHotspot = (indexToRemove) => {
        onChange(hotspots.filter((_, idx) => idx !== indexToRemove));
    };

    const activeSpots = hotspots
        .map((spot, idx) => ({ spot, idx }))
        .filter(({ spot }) => Number(spot.step) === selectedStep);

    return (
        <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
                <div>
                    <h4 className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                        <Crosshair className="w-4 h-4 text-purple-400" />
                        <span>Interactive Hotspot Editor</span>
                    </h4>
                    <p className="text-[11px] text-slate-400">
                        Select a step and click on the image to place a pulse or directional arrow.
                    </p>
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        Step
                    </label>
                    <select
                        value={selectedStep}
                        onChange={(e) => setSelectedStep(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white"
                    >
                        {Array.from({ length: stepCount }, (_, i) => i + 1).map((num) => (
                            <option key={num} value={num}>
                                Step {num}
                            </option>
                        ))}
                    </select>
                </div>

                <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        Marker Type
                    </label>
                    <div className="flex rounded-lg overflow-hidden border border-slate-700">
                        <button
                            type="button"
                            onClick={() => setSpotType('pulse')}
                            className={`flex-1 py-1.5 text-xs font-semibold transition ${
                                spotType === 'pulse'
                                    ? 'bg-purple-600 text-white'
                                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                            }`}
                        >
                            Pulse
                        </button>
                        <button
                            type="button"
                            onClick={() => setSpotType('arrow')}
                            className={`flex-1 py-1.5 text-xs font-semibold transition ${
                                spotType === 'arrow'
                                    ? 'bg-purple-600 text-white'
                                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                            }`}
                        >
                            Arrow
                        </button>
                    </div>
                </div>

                <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        Label (optional)
                    </label>
                    <input
                        type="text"
                        value={label}
                        onChange={(e) => setLabel(e.target.value)}
                        placeholder="e.g. Stabilise thigh"
                        className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500"
                    />
                </div>
            </div>

            {spotType === 'arrow' && (
                <div className="flex items-center gap-3">
                    <label className="text-[11px] font-semibold text-slate-400 shrink-0">
                        Arrow Angle: {angle}°
                    </label>
                    <input
                        type="range"
                        min="-180"
                        max="180"
                        step="5"
                        value={angle}
                        onChange={(e) => setAngle(Number(e.target.value))}
                        className="w-full accent-purple-500"
                    />
                </div>
            )}

            {imageUrl ? (
                <div
                    ref={stageRef}
                    onClick={handleStageClick}
                    role="button"
                    tabIndex={0}
                    aria-label="Click on image to add hotspot"
                    className="relative aspect-[1376/768] w-full rounded-xl overflow-hidden border border-slate-700 cursor-crosshair select-none bg-slate-900"
                >
                    <img
                        src={imageUrl}
                        alt="Hotspot placement preview"
                        className="w-full h-full object-cover pointer-events-none"
                    />

                    {activeSpots.map(({ spot, idx }) => (
                        <div
                            key={idx}
                            style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
                            className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center"
                        >
                            {spot.type === 'arrow' ? (
                                <div style={{ transform: `rotate(${Number(spot.angle) || 0}deg)` }}>
                                    <svg width="36" height="36" viewBox="0 0 44 44" fill="none">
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
                                        />
                                    </svg>
                                </div>
                            ) : (
                                <span className="w-4 h-4 rounded-full bg-[#5B2EFF] border-2 border-white shadow-md ring-4 ring-[#5B2EFF]/40" />
                            )}
                            {spot.label && (
                                <span className="mt-0.5 px-1.5 py-0.5 rounded bg-slate-950/90 text-white text-[10px] font-semibold whitespace-nowrap">
                                    {spot.label}
                                </span>
                            )}
                        </div>
                    ))}
                </div>
            ) : (
                <p className="text-[11px] text-amber-400">
                    Upload a guide image first to place hotspots visually.
                </p>
            )}

            {hotspots.length > 0 && (
                <div className="space-y-1.5 pt-1">
                    <p className="text-[11px] font-semibold text-slate-400">
                        Saved Hotspots ({hotspots.length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                        {hotspots.map((spot, idx) => (
                            <span
                                key={idx}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-200"
                            >
                                <span>
                                    Step {spot.step} · {spot.type}
                                    {spot.type === 'arrow' ? ` (${spot.angle || 0}°)` : ''}
                                    {spot.label ? ` · "${spot.label}"` : ''}
                                    {' '}({spot.x}%, {spot.y}%)
                                </span>
                                <button
                                    type="button"
                                    onClick={() => removeHotspot(idx)}
                                    aria-label="Remove hotspot"
                                    className="text-slate-400 hover:text-rose-400"
                                >
                                    <Trash2 className="w-3 h-3" />
                                </button>
                            </span>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
