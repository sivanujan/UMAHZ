<?php

namespace App\Http\Controllers;

use App\Models\AcupunctureMeridian;
use App\Models\AcupuncturePoint;
use App\Scopes\TenantScope;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class AcupunctureController extends Controller
{
    public function index(Request $request): Response
    {
        $tenantId = TenantScope::getTenantId();
        abort_unless($tenantId, 404);

        $search = trim((string) $request->query('search', ''));
        $meridianFilter = trim((string) $request->query('meridian', 'all'));
        $pregnancyOnly = filter_var($request->query('pregnancy_caution', false), FILTER_VALIDATE_BOOLEAN);
        $highRiskOnly = filter_var($request->query('high_risk', false), FILTER_VALIDATE_BOOLEAN);

        $meridians = AcupunctureMeridian::query()
            ->whereHas('points', fn ($q) => $q->published())
            ->withCount(['points as published_points_count' => fn ($q) => $q->published()])
            ->withExists(['points as has_needs_correction' => fn ($q) => $q->where('review_status', AcupuncturePoint::REVIEW_NEEDS_CORRECTION)])
            ->orderBy('sort_order')
            ->get()
            ->map(fn (AcupunctureMeridian $m) => [
                'id' => $m->id,
                'code' => $m->code,
                'slug' => $m->slug,
                'name' => $m->name,
                'chinese_name' => $m->chinese_name,
                'channel' => $m->channel,
                'sort_order' => $m->sort_order,
                'points_count' => $m->points_count,
                'published_points_count' => (int) $m->published_points_count,
                'show_chart' => ! $m->has_needs_correction,
                'chart_url' => $m->has_needs_correction ? null : $m->chart_url,
            ]);

        $hasActiveFilters = $search !== ''
            || ($meridianFilter !== '' && $meridianFilter !== 'all')
            || $pregnancyOnly
            || $highRiskOnly;

        $pointsQuery = AcupuncturePoint::published()
            ->with('meridian:id,code,slug,name,sort_order')
            ->join('acupuncture_meridians', 'acupuncture_points.meridian_id', '=', 'acupuncture_meridians.id')
            ->select('acupuncture_points.*')
            ->orderBy('acupuncture_meridians.sort_order')
            ->orderBy('acupuncture_points.number');

        if ($meridianFilter !== '' && $meridianFilter !== 'all') {
            $pointsQuery->where('acupuncture_points.meridian_code', $meridianFilter);
        }

        if ($pregnancyOnly) {
            $pointsQuery->where('acupuncture_points.pregnancy_caution', true);
        }

        if ($highRiskOnly) {
            $pointsQuery->where('acupuncture_points.high_risk', true);
        }

        if ($search !== '') {
            $lower = mb_strtolower($search);
            $like = "%{$lower}%";
            $pointsQuery->where(function ($q) use ($like) {
                $q->whereRaw('LOWER(acupuncture_points.code) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(acupuncture_points.pinyin) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(acupuncture_points.english) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(acupuncture_points.chinese) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(CAST(acupuncture_points.functions AS TEXT)) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(CAST(acupuncture_points.uses AS TEXT)) LIKE ?', [$like]);
            });
        }

        $points = $hasActiveFilters
            ? $pointsQuery->get()->map(fn (AcupuncturePoint $p) => $this->serializePointSummary($p))
            : [];

        return Inertia::render('Acupuncture/Index', [
            'meridians' => $meridians,
            'points' => $points,
            'hasActiveFilters' => $hasActiveFilters,
            'totalPublishedPoints' => AcupuncturePoint::published()->count(),
            'filters' => [
                'search' => $search,
                'meridian' => $meridianFilter,
                'pregnancy_caution' => $pregnancyOnly,
                'high_risk' => $highRiskOnly,
            ],
        ]);
    }

    public function meridian(Request $request, string $slug): Response
    {
        $tenantId = TenantScope::getTenantId();
        abort_unless($tenantId, 404);

        $meridian = AcupunctureMeridian::where('slug', $slug)->firstOrFail();

        $points = AcupuncturePoint::published()
            ->where('meridian_id', $meridian->id)
            ->orderBy('number')
            ->get();

        abort_if($points->isEmpty(), 404);

        $hasNeedsCorrection = AcupuncturePoint::where('meridian_id', $meridian->id)
            ->where('review_status', AcupuncturePoint::REVIEW_NEEDS_CORRECTION)
            ->exists();

        return Inertia::render('Acupuncture/Meridian', [
            'meridian' => [
                'id' => $meridian->id,
                'code' => $meridian->code,
                'slug' => $meridian->slug,
                'name' => $meridian->name,
                'chinese_name' => $meridian->chinese_name,
                'channel' => $meridian->channel,
                'points_count' => $meridian->points_count,
                'published_points_count' => $points->count(),
                'show_chart' => ! $hasNeedsCorrection,
                'chart_url' => $hasNeedsCorrection ? null : $meridian->chart_url,
            ],
            'points' => $points->map(fn (AcupuncturePoint $p) => $this->serializePointSummary($p)),
        ]);
    }

    public function point(Request $request, string $slug): Response
    {
        $tenantId = TenantScope::getTenantId();
        abort_unless($tenantId, 404);

        $point = AcupuncturePoint::published()
            ->with('meridian:id,code,slug,name,chinese_name,channel')
            ->where('slug', $slug)
            ->firstOrFail();

        $previous = AcupuncturePoint::published()
            ->where('meridian_id', $point->meridian_id)
            ->where('number', '<', $point->number)
            ->orderByDesc('number')
            ->first(['code', 'slug', 'pinyin', 'english', 'number']);

        $next = AcupuncturePoint::published()
            ->where('meridian_id', $point->meridian_id)
            ->where('number', '>', $point->number)
            ->orderBy('number')
            ->first(['code', 'slug', 'pinyin', 'english', 'number']);

        $hasValidAudio = $point->hasValidAudio();

        return Inertia::render('Acupuncture/Point', [
            'point' => [
                'id' => $point->id,
                'code' => $point->code,
                'slug' => $point->slug,
                'meridian_code' => $point->meridian_code,
                'number' => $point->number,
                'pinyin' => $point->pinyin,
                'chinese' => $point->chinese,
                'english' => $point->english,
                'point_type' => $point->point_type,
                'location' => $point->location,
                'how_to_find' => $point->how_to_find,
                'needle_depth' => $point->needle_depth,
                'needle_angle' => $point->needle_angle,
                'functions' => $point->functions ?? [],
                'uses' => $point->uses ?? [],
                'cautions' => $point->cautions,
                'pregnancy_caution' => $point->pregnancy_caution,
                'high_risk' => $point->high_risk,
                'do_not_needle' => $point->do_not_needle,
                'poster_url' => $point->poster_url,
                'audio_url' => $hasValidAudio ? $point->audio_url : null,
                'audio_seconds' => $hasValidAudio ? $point->audio_seconds : null,
                'audio_transcript' => $hasValidAudio ? $point->audio_transcript : null,
                'meridian' => $point->meridian ? [
                    'code' => $point->meridian->code,
                    'slug' => $point->meridian->slug,
                    'name' => $point->meridian->name,
                    'chinese_name' => $point->meridian->chinese_name,
                    'channel' => $point->meridian->channel,
                ] : null,
            ],
            'previousPoint' => $previous ? [
                'code' => $previous->code,
                'slug' => $previous->slug,
                'pinyin' => $previous->pinyin,
                'english' => $previous->english,
            ] : null,
            'nextPoint' => $next ? [
                'code' => $next->code,
                'slug' => $next->slug,
                'pinyin' => $next->pinyin,
                'english' => $next->english,
            ] : null,
        ]);
    }

    private function serializePointSummary(AcupuncturePoint $p): array
    {
        return [
            'id' => $p->id,
            'code' => $p->code,
            'slug' => $p->slug,
            'meridian_code' => $p->meridian_code,
            'meridian_name' => $p->relationLoaded('meridian') && $p->meridian ? $p->meridian->name : null,
            'meridian_slug' => $p->relationLoaded('meridian') && $p->meridian ? $p->meridian->slug : null,
            'number' => $p->number,
            'pinyin' => $p->pinyin,
            'chinese' => $p->chinese,
            'english' => $p->english,
            'point_type' => $p->point_type,
            'functions' => $p->functions ?? [],
            'uses' => $p->uses ?? [],
            'pregnancy_caution' => $p->pregnancy_caution,
            'high_risk' => $p->high_risk,
            'do_not_needle' => $p->do_not_needle,
            'poster_url' => $p->poster_url,
            'has_audio' => $p->hasValidAudio(),
        ];
    }
}
