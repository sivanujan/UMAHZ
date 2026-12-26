<?php

namespace App\Console\Commands;

use App\Models\AcupunctureMeridian;
use App\Models\AcupuncturePoint;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

class ImportAcupuncturePoints extends Command
{
    protected $signature = 'acupuncture:import
        {--dry-run : Preview import without writing to the database}
        {--approve-pending : Set pending points in points.json to approved (never touches needs_correction)}
        {--publish-approved : Publish points with review_status = approved}
        {--json= : Optional path to points.json}
        {--assets-dir= : Optional base directory for chart and poster files}';

    protected $description = 'Import acupuncture meridians and points from public/acupuncture/umahz-acupuncture/data/points.json';

    private const ASSET_PREFIX = 'acupuncture/umahz-acupuncture/';

    public function handle(): int
    {
        $assetsDir = $this->option('assets-dir')
            ? rtrim((string) $this->option('assets-dir'), '/\\')
            : public_path('acupuncture/umahz-acupuncture');

        $jsonPath = $this->option('json') ?: $assetsDir . DIRECTORY_SEPARATOR . 'data' . DIRECTORY_SEPARATOR . 'points.json';

        if (! File::exists($jsonPath)) {
            $this->error("JSON file not found at: {$jsonPath}");

            return self::FAILURE;
        }

        $data = json_decode(File::get($jsonPath), true);

        if (! is_array($data) || ! is_array($data['meridians'] ?? null) || ! is_array($data['points'] ?? null)) {
            $this->error('Invalid JSON in points.json: expected "meridians" and "points" arrays.');

            return self::FAILURE;
        }

        $meridians = $data['meridians'];
        $points = $data['points'];

        // Validate meridians and chart files
        $meridianCodesInJson = [];
        foreach ($meridians as $idx => $m) {
            $code = trim((string) ($m['code'] ?? ''));
            $slug = trim((string) ($m['slug'] ?? ''));
            $name = trim((string) ($m['name'] ?? ''));

            if ($code === '' || $slug === '' || $name === '') {
                $this->error("Invalid meridian at index {$idx}: missing code, slug, or name.");

                return self::FAILURE;
            }

            $chartRel = ltrim(trim((string) ($m['chart'] ?? '')), '/');
            if ($chartRel === '') {
                $this->error("Meridian {$code} is missing a chart path.");

                return self::FAILURE;
            }

            $chartFull = $assetsDir . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $chartRel);
            if (! File::exists($chartFull)) {
                $this->error("Missing chart image for meridian {$code}: {$chartFull}");

                return self::FAILURE;
            }

            $meridianCodesInJson[$code] = true;
        }

        // Validate points and poster files
        $statusCounts = [
            AcupuncturePoint::REVIEW_APPROVED => 0,
            AcupuncturePoint::REVIEW_PENDING => 0,
            AcupuncturePoint::REVIEW_NEEDS_CORRECTION => 0,
        ];

        $existingMeridians = AcupunctureMeridian::all()->keyBy('code');
        $existingPoints = AcupuncturePoint::all()->keyBy('code');
        $pointCodesInJson = [];

        foreach ($points as $idx => $p) {
            $code = trim((string) ($p['code'] ?? ''));
            $slug = trim((string) ($p['slug'] ?? ''));
            $meridianCode = trim((string) ($p['meridian'] ?? ''));
            $reviewStatus = trim((string) ($p['review_status'] ?? AcupuncturePoint::REVIEW_PENDING));

            if ($code === '' || $slug === '' || $meridianCode === '') {
                $this->error("Invalid point at index {$idx}: missing code, slug, or meridian.");

                return self::FAILURE;
            }

            if (! isset($meridianCodesInJson[$meridianCode]) && ! $existingMeridians->has($meridianCode)) {
                $this->error("Point {$code} references unknown meridian '{$meridianCode}'.");

                return self::FAILURE;
            }

            if (! in_array($reviewStatus, AcupuncturePoint::REVIEW_STATUSES, true)) {
                $this->error("Point {$code} has invalid review_status '{$reviewStatus}'.");

                return self::FAILURE;
            }

            $posterRel = ltrim(trim((string) ($p['poster'] ?? '')), '/');
            if ($posterRel === '') {
                $this->error("Point {$code} is missing a poster path.");

                return self::FAILURE;
            }

            $posterFull = $assetsDir . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $posterRel);
            if (! File::exists($posterFull)) {
                $this->error("Missing poster image for point {$code}: {$posterFull}");

                return self::FAILURE;
            }

            $pointCodesInJson[$code] = true;
            $statusCounts[$reviewStatus]++;
        }

        $missingMeridians = $existingMeridians->keys()->reject(fn (string $code) => isset($meridianCodesInJson[$code]))->values();
        $missingPoints = $existingPoints->keys()->reject(fn (string $code) => isset($pointCodesInJson[$code]))->values();

        if ($missingMeridians->isNotEmpty() || $missingPoints->isNotEmpty()) {
            if ($missingMeridians->isNotEmpty()) {
                $this->error('Database has meridians not in points.json: ' . $missingMeridians->implode(', '));
            }
            if ($missingPoints->isNotEmpty()) {
                $this->error('Database has points not in points.json: ' . $missingPoints->implode(', '));
            }

            return self::FAILURE;
        }

        $dryRun = (bool) $this->option('dry-run');
        $approvePending = (bool) $this->option('approve-pending');
        $publishApproved = (bool) $this->option('publish-approved');

        $meridianNew = 0;
        $meridianUpdated = 0;
        foreach ($meridians as $m) {
            $code = trim((string) $m['code']);
            if ($existingMeridians->has($code)) {
                $meridianUpdated++;
            } else {
                $meridianNew++;
            }
        }

        $pointNew = 0;
        $pointUpdated = 0;
        foreach ($points as $p) {
            $code = trim((string) $p['code']);
            if ($existingPoints->has($code)) {
                $pointUpdated++;
            } else {
                $pointNew++;
            }
        }

        $unpublishedAfter = [];

        if (! $dryRun) {
            DB::transaction(function () use ($meridians, $points, $approvePending, $publishApproved, &$unpublishedAfter) {
                $meridianMap = AcupunctureMeridian::all()->keyBy('code');

                foreach ($meridians as $m) {
                    $code = trim((string) $m['code']);
                    $chartPath = $this->prefixAssetPath((string) $m['chart']);

                    $meridian = AcupunctureMeridian::updateOrCreate(
                        ['code' => $code],
                        [
                            'slug' => trim((string) $m['slug']),
                            'name' => trim((string) $m['name']),
                            'chinese_name' => (string) ($m['chinese_name'] ?? ''),
                            'channel' => isset($m['channel']) ? trim((string) $m['channel']) : null,
                            'sort_order' => (int) ($m['sort_order'] ?? 0),
                            'points_count' => (int) ($m['points_count'] ?? 0),
                            'chart_path' => $chartPath,
                        ]
                    );

                    $meridianMap->put($code, $meridian);
                }

                foreach ($points as $p) {
                    $code = trim((string) $p['code']);
                    $meridianCode = trim((string) $p['meridian']);
                    $meridian = $meridianMap->get($meridianCode);

                    $incomingStatus = trim((string) ($p['review_status'] ?? AcupuncturePoint::REVIEW_PENDING));
                    if ($incomingStatus === AcupuncturePoint::REVIEW_PENDING && $approvePending) {
                        $targetStatusFromJson = AcupuncturePoint::REVIEW_APPROVED;
                    } else {
                        $targetStatusFromJson = $incomingStatus;
                    }

                    $existing = AcupuncturePoint::where('code', $code)->first();

                    if ($existing) {
                        if ($targetStatusFromJson === AcupuncturePoint::REVIEW_NEEDS_CORRECTION) {
                            $finalStatus = AcupuncturePoint::REVIEW_NEEDS_CORRECTION;
                            $isPublished = false;
                        } elseif ($existing->review_status === AcupuncturePoint::REVIEW_APPROVED) {
                            // Never downgrade an already-approved point or unpublish a live point;
                            // if an admin switched it off on purpose (approved + is_published=false), keep it off.
                            $finalStatus = AcupuncturePoint::REVIEW_APPROVED;
                            $isPublished = $existing->is_published;
                        } else {
                            // Existing point was pending or needs_correction (e.g. LI2, LI3, LI4)
                            $finalStatus = $targetStatusFromJson;
                            $isPublished = ($publishApproved && $finalStatus === AcupuncturePoint::REVIEW_APPROVED)
                                ? true
                                : $existing->is_published;
                        }
                    } else {
                        $finalStatus = $targetStatusFromJson;
                        $isPublished = $publishApproved && $finalStatus === AcupuncturePoint::REVIEW_APPROVED;
                    }

                    $point = AcupuncturePoint::updateOrCreate(
                        ['code' => $code],
                        [
                            'meridian_id' => $meridian->id,
                            'slug' => trim((string) $p['slug']),
                            'meridian_code' => $meridianCode,
                            'number' => (int) ($p['number'] ?? 0),
                            'pinyin' => (string) ($p['pinyin'] ?? ''),
                            'chinese' => (string) ($p['chinese'] ?? ''),
                            'english' => (string) ($p['english'] ?? ''),
                            'point_type' => isset($p['point_type']) && $p['point_type'] !== '' ? (string) $p['point_type'] : null,
                            'location' => (string) ($p['location'] ?? ''),
                            'how_to_find' => isset($p['how_to_find']) && $p['how_to_find'] !== '' ? (string) $p['how_to_find'] : null,
                            'needle_depth' => isset($p['needle_depth']) && $p['needle_depth'] !== '' ? (string) $p['needle_depth'] : null,
                            'needle_angle' => isset($p['needle_angle']) && $p['needle_angle'] !== '' ? (string) $p['needle_angle'] : null,
                            'functions' => array_values(array_map('strval', $p['functions'] ?? [])),
                            'uses' => array_values(array_map('strval', $p['uses'] ?? [])),
                            'cautions' => isset($p['cautions']) && $p['cautions'] !== '' ? (string) $p['cautions'] : null,
                            'pregnancy_caution' => (bool) ($p['pregnancy_caution'] ?? false),
                            'high_risk' => (bool) ($p['high_risk'] ?? false),
                            'do_not_needle' => (bool) ($p['do_not_needle'] ?? false),
                            'poster_path' => $this->prefixAssetPath((string) $p['poster']),
                            'review_status' => $finalStatus,
                            'review_note' => isset($p['review_note']) && $p['review_note'] !== '' ? (string) $p['review_note'] : null,
                            'is_published' => $isPublished,
                        ]
                    );

                    if (! $point->is_published) {
                        $reason = match ($point->review_status) {
                            AcupuncturePoint::REVIEW_NEEDS_CORRECTION => 'needs_correction',
                            AcupuncturePoint::REVIEW_PENDING => 'pending review',
                            default => 'switched off by admin',
                        };
                        $unpublishedAfter[] = [$point->code, $point->review_status, $reason];
                    }
                }
            });
        }

        $this->table(
            ['Entity', 'Total in JSON', 'New', 'Updated'],
            [
                ['Meridians', count($meridians), $meridianNew, $meridianUpdated],
                ['Points', count($points), $pointNew, $pointUpdated],
            ]
        );

        $this->table(
            ['Review Status', 'Count'],
            [
                ['approved', $statusCounts[AcupuncturePoint::REVIEW_APPROVED]],
                ['pending', $statusCounts[AcupuncturePoint::REVIEW_PENDING]],
                ['needs_correction', $statusCounts[AcupuncturePoint::REVIEW_NEEDS_CORRECTION]],
            ]
        );

        if ($dryRun) {
            $this->warn('Dry run enabled — no database changes were written.');
        } else {
            if ($unpublishedAfter !== []) {
                $this->warn('Unpublished points after import:');
                $this->table(['Code', 'Review Status', 'Reason'], $unpublishedAfter);
            }
            $this->info('Acupuncture points import completed.');
        }

        return self::SUCCESS;
    }

    private function prefixAssetPath(string $relativePath): string
    {
        $clean = ltrim(trim($relativePath), '/');

        if (Str::startsWith($clean, self::ASSET_PREFIX)) {
            return $clean;
        }

        return self::ASSET_PREFIX . $clean;
    }
}
