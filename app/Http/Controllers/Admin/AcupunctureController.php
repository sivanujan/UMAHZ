<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\AcupunctureMeridian;
use App\Models\AcupuncturePoint;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class AcupunctureController extends Controller
{
    public function index(Request $request): Response
    {
        $statusFilter = trim((string) $request->query('review_status', 'all'));
        $meridianFilter = trim((string) $request->query('meridian', 'all'));
        $search = trim((string) $request->query('search', ''));

        $query = AcupuncturePoint::query()
            ->with('meridian:id,code,name,sort_order')
            ->join('acupuncture_meridians', 'acupuncture_points.meridian_id', '=', 'acupuncture_meridians.id')
            ->select('acupuncture_points.*')
            ->orderBy('acupuncture_meridians.sort_order')
            ->orderBy('acupuncture_points.number');

        if ($statusFilter !== '' && $statusFilter !== 'all' && in_array($statusFilter, AcupuncturePoint::REVIEW_STATUSES, true)) {
            $query->where('acupuncture_points.review_status', $statusFilter);
        }

        if ($meridianFilter !== '' && $meridianFilter !== 'all') {
            $query->where('acupuncture_points.meridian_code', $meridianFilter);
        }

        if ($search !== '') {
            $lower = mb_strtolower($search);
            $like = "%{$lower}%";
            $query->where(function ($q) use ($like) {
                $q->whereRaw('LOWER(acupuncture_points.code) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(acupuncture_points.pinyin) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(acupuncture_points.english) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(acupuncture_points.chinese) LIKE ?', [$like]);
            });
        }

        $points = $query->paginate(50)->withQueryString()->through(fn (AcupuncturePoint $p) => [
            'id' => $p->id,
            'code' => $p->code,
            'slug' => $p->slug,
            'meridian_code' => $p->meridian_code,
            'meridian_name' => $p->meridian?->name,
            'number' => $p->number,
            'pinyin' => $p->pinyin,
            'chinese' => $p->chinese,
            'english' => $p->english,
            'point_type' => $p->point_type,
            'location' => $p->location,
            'how_to_find' => $p->how_to_find,
            'needle_depth' => $p->needle_depth,
            'needle_angle' => $p->needle_angle,
            'functions' => $p->functions ?? [],
            'uses' => $p->uses ?? [],
            'cautions' => $p->cautions,
            'pregnancy_caution' => $p->pregnancy_caution,
            'high_risk' => $p->high_risk,
            'do_not_needle' => $p->do_not_needle,
            'poster_url' => $p->poster_url,
            'audio_url' => $p->audio_url,
            'voice_status' => empty($p->audio_path)
                ? 'No'
                : ($p->hasValidAudio() ? 'Yes' : 'Text changed'),
            'review_status' => $p->review_status,
            'review_note' => $p->review_note,
            'is_published' => $p->is_published,
        ]);

        $stats = [
            'total' => AcupuncturePoint::count(),
            'published' => AcupuncturePoint::where('is_published', true)->count(),
            'approved' => AcupuncturePoint::where('review_status', AcupuncturePoint::REVIEW_APPROVED)->count(),
            'pending' => AcupuncturePoint::where('review_status', AcupuncturePoint::REVIEW_PENDING)->count(),
            'needs_correction' => AcupuncturePoint::where('review_status', AcupuncturePoint::REVIEW_NEEDS_CORRECTION)->count(),
        ];

        $meridians = AcupunctureMeridian::orderBy('sort_order')
            ->get(['code', 'name'])
            ->map(fn ($m) => ['code' => $m->code, 'name' => $m->name]);

        return Inertia::render('Admin/Acupuncture/Index', [
            'points' => $points,
            'meridians' => $meridians,
            'stats' => $stats,
            'filters' => [
                'review_status' => $statusFilter,
                'meridian' => $meridianFilter,
                'search' => $search,
            ],
        ]);
    }

    public function togglePublish(Request $request, AcupuncturePoint $point): RedirectResponse
    {
        $publish = $request->has('is_published')
            ? $request->boolean('is_published')
            : ! $point->is_published;

        if ($publish && $point->review_status === AcupuncturePoint::REVIEW_NEEDS_CORRECTION) {
            return back()->withErrors([
                'publish' => "Point {$point->code} is marked as needs_correction and cannot be published.",
            ]);
        }

        if ($publish) {
            if ($point->review_status === AcupuncturePoint::REVIEW_PENDING) {
                $point->review_status = AcupuncturePoint::REVIEW_APPROVED;
            }
            $point->is_published = true;
        } else {
            $point->is_published = false;
        }

        $point->save();

        return back()->with('success', $point->is_published
            ? "Point {$point->code} ({$point->pinyin}) published."
            : "Point {$point->code} ({$point->pinyin}) unpublished.");
    }
}
