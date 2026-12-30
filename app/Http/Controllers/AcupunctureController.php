<?php

namespace App\Http\Controllers;

use App\Models\AcupunctureMeridian;
use App\Models\AcupuncturePoint;
use App\Scopes\TenantScope;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class AcupunctureController extends Controller
{
    private const MERIDIAN_ALIASES = [
        'lu' => 'LU',
        'li' => 'LI',
        'st' => 'ST',
        'sp' => 'SP',
        'ht' => 'HT',
        'si' => 'SI',
        'bl' => 'BL',
        'ki' => 'KI',
        'pc' => 'PC',
        'sj' => 'SJ',
        'gb' => 'GB',
        'lr' => 'LR',
        'du' => 'DU',
        'ren' => 'REN',
        'ex' => 'EX',
        'lv' => 'LR',
        'liv' => 'LR',
        'ub' => 'BL',
        'kd' => 'KI',
        'he' => 'HT',
        'h' => 'HT',
        'p' => 'PC',
        'te' => 'SJ',
        'tb' => 'SJ',
        'tw' => 'SJ',
        'gv' => 'DU',
        'cv' => 'REN',
        'rn' => 'REN',
        'lung' => 'LU',
        'large intestine' => 'LI',
        'stomach' => 'ST',
        'spleen' => 'SP',
        'heart' => 'HT',
        'small intestine' => 'SI',
        'bladder' => 'BL',
        'urinary bladder' => 'BL',
        'kidney' => 'KI',
        'pericardium' => 'PC',
        'sanjiao' => 'SJ',
        'san jiao' => 'SJ',
        'triple energizer' => 'SJ',
        'triple warmer' => 'SJ',
        'triple burner' => 'SJ',
        'gall bladder' => 'GB',
        'gallbladder' => 'GB',
        'liver' => 'LR',
        'du mai' => 'DU',
        'governing vessel' => 'DU',
        'ren mai' => 'REN',
        'conception vessel' => 'REN',
        'extra points' => 'EX',
    ];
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
            $points = $this->filterAndSortPointsBySearch($pointsQuery->get(), $search)
                ->map(fn (AcupuncturePoint $p) => $this->serializePointSummary($p))
                ->values();
        } else {
            $points = $hasActiveFilters
                ? $pointsQuery->get()->map(fn (AcupuncturePoint $p) => $this->serializePointSummary($p))
                : [];
        }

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

    private function filterAndSortPointsBySearch(Collection $points, string $search): Collection
    {
        $codeTarget = $this->resolveCodeTarget($search);
        if ($codeTarget !== null) {
            return $points
                ->filter(function (AcupuncturePoint $point) use ($codeTarget) {
                    $normalized = $this->normalizeCode($point->code);

                    return $normalized === $codeTarget || str_starts_with($normalized, $codeTarget);
                })
                ->sortBy(function (AcupuncturePoint $point) use ($codeTarget) {
                    $normalized = $this->normalizeCode($point->code);
                    $rank = $normalized === $codeTarget ? 0 : 1;

                    return sprintf(
                        '%d-%06d-%06d',
                        $rank,
                        $point->meridian?->sort_order ?? 999999,
                        $point->number
                    );
                });
        }

        $spaced = trim((string) preg_replace('/[\s.\-]+/u', ' ', mb_strtolower($search)));
        $meridianMatch = self::MERIDIAN_ALIASES[$spaced] ?? null;
        $words = preg_split('/\s+/u', mb_strtolower(trim($search)), -1, PREG_SPLIT_NO_EMPTY) ?: [];

        return $points->filter(function (AcupuncturePoint $point) use ($meridianMatch, $words) {
            if ($meridianMatch !== null && $point->meridian_code === $meridianMatch) {
                return true;
            }

            return $this->pointMatchesWords($point, $words);
        });
    }

    private function resolveCodeTarget(string $search): ?string
    {
        $spaced = trim((string) preg_replace('/[\s.\-]+/u', ' ', mb_strtolower($search)));
        if (preg_match('/^(.+?)\s*0*(\d+)$/u', $spaced, $matches)) {
            $prefix = trim($matches[1]);
            $number = ltrim($matches[2], '0');
            $number = $number === '' ? '0' : $number;

            if (isset(self::MERIDIAN_ALIASES[$prefix])) {
                return strtolower(self::MERIDIAN_ALIASES[$prefix]) . $number;
            }
        }

        $normalized = $this->normalizeCode($search);
        if (preg_match('/^[a-z]+\d+$/', $normalized)) {
            return $normalized;
        }

        return null;
    }

    private function normalizeCode(string $value): string
    {
        $clean = str_replace([' ', '.', '-'], '', mb_strtolower(trim($value)));

        return (string) preg_replace('/(?<!\d)0+(\d)/', '$1', $clean);
    }

    /**
     * @param array<int, string> $words
     */
    private function pointMatchesWords(AcupuncturePoint $point, array $words): bool
    {
        if ($words === []) {
            return true;
        }

        $haystack = mb_strtolower(implode(' ', array_filter([
            $point->code,
            $point->pinyin,
            $point->english,
            $point->chinese,
            $point->meridian?->name,
            implode(' ', $point->functions ?? []),
            implode(' ', $point->uses ?? []),
        ])));
        $normalizedCode = $this->normalizeCode($point->code);

        foreach ($words as $word) {
            $normalizedWord = $this->normalizeCode($word);
            $matchesText = str_contains($haystack, $word);
            $matchesCode = $normalizedWord !== '' && str_contains($normalizedCode, $normalizedWord);

            if (! $matchesText && ! $matchesCode) {
                return false;
            }
        }

        return true;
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
