<?php

namespace App\Console\Commands;

use App\Models\AssessmentTest;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

class ImportClinicalTests extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'clinical-tests:import {--dry-run : Preview matches without writing to the database} {--json= : Optional path to tests.json}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Import clinical test guides, images, and posters from public/test/umahz-clinical-tests/data/tests.json';

    private const REGION_MAP = [
        'Knee' => 'knee',
        'Ankle & Foot' => 'ankle_foot',
        'Cervical Spine' => 'cervical',
        'Lumbar Spine' => 'lumbar',
        'Hip' => 'hip',
        'Shoulder' => 'shoulder',
        'Elbow & Wrist' => 'elbow',
    ];

    /**
     * Slugs in the "Elbow & Wrist" region that belong under the Wrist & Hand filter.
     */
    private const WRIST_HAND_SLUGS = [
        'phalens-test',
        'tinels-test-wrist',
        'finkelstein-test',
        'murphys-sign-wrist',
        'ulnomeniscotriquetral-dorsal-glide-test',
        'watson-test-scaphoid-shift',
        'allen-test',
        'froments-paper-sign',
        'pinch-grip-test',
    ];

    private const ASSET_PREFIX = 'test/umahz-clinical-tests/';

    public function handle(): int
    {
        $jsonPath = $this->option('json') ?: public_path('test/umahz-clinical-tests/data/tests.json');

        if (! File::exists($jsonPath)) {
            $this->error("JSON file not found at: {$jsonPath}");

            return self::FAILURE;
        }

        $items = json_decode(File::get($jsonPath), true);

        if (! is_array($items)) {
            $this->error('Invalid JSON in tests.json');

            return self::FAILURE;
        }

        $dryRun = (bool) $this->option('dry-run');
        $existingTests = AssessmentTest::platform()->get();
        $aliasMap = (array) config('clinical_tests.aliases', []);
        $matchedDbIds = [];

        $matched = 0;
        $created = 0;
        $skipped = 0;
        $rows = [];

        foreach ($items as $item) {
            $name = trim((string) ($item['name'] ?? ''));
            $slug = trim((string) ($item['slug'] ?? ''));
            $region = trim((string) ($item['region'] ?? ''));

            if ($name === '' || $slug === '') {
                $skipped++;
                $rows[] = [($item['id'] ?? '-') . ' ' . ($name ?: '(missing)'), 'SKIPPED (missing name/slug)', '-'];
                continue;
            }

            $bodyRegion = $this->resolveBodyRegion($region, $slug);
            $match = $this->findMatchingTest($existingTests, $name, $slug, $bodyRegion, $aliasMap);

            if ($match && isset($matchedDbIds[$match->id])) {
                $this->error("Collision detected: '{$name}' ({$slug}) matched DB test '{$match->name}' ({$match->id}) which was already matched by '{$matchedDbIds[$match->id]}'. Aborting.");

                return self::FAILURE;
            }

            $imagePath = $this->prefixPath($item['image'] ?? null);
            $posterPath = $this->prefixPath($item['poster'] ?? null);
            $posterPngPath = $this->prefixPath($item['poster_png'] ?? null);
            $steps = array_values(array_map('strval', $item['steps'] ?? []));

            $payload = [
                'slug' => $slug,
                'body_region' => $bodyRegion,
                'region' => $region,
                'assesses' => trim((string) ($item['assesses'] ?? '')),
                'steps' => $steps,
                'positive_finding' => trim((string) ($item['positive'] ?? '')),
                'negative_finding' => trim((string) ($item['negative'] ?? '')),
                'clinical_tip' => trim((string) ($item['tip'] ?? '')),
                'image_path' => $imagePath,
                'poster_path' => $posterPath,
                'poster_png_path' => $posterPngPath,
            ];

            $imageExists = $imagePath && File::exists(public_path($imagePath)) ? 'yes' : 'no';
            $posterExists = $posterPath && File::exists(public_path($posterPath)) ? 'yes' : 'no';

            if ($match) {
                $matchedDbIds[$match->id] = $name;
                if (! $dryRun) {
                    // Never overwrite or clear existing video fields or admin-edited hotspots
                    $match->update(array_merge($payload, [
                        'status' => AssessmentTest::STATUS_REVIEWED,
                        'reviewed_at' => $match->reviewed_at ?? now(),
                    ]));
                }
                $matched++;
                $rows[] = [
                    ($item['id'] ?? '-') . ' ' . $name,
                    $match->id . ' | ' . $match->name . ' [' . ($dryRun ? $match->status : 'reviewed') . ']',
                    "img:{$imageExists} / poster:{$posterExists}",
                ];
            } else {
                $numberedProcedure = implode("\n", array_map(
                    fn (string $step, int $idx) => ($idx + 1) . '. ' . $step,
                    $steps,
                    array_keys($steps)
                ));

                if (! $dryRun) {
                    $createdTest = AssessmentTest::create(array_merge($payload, [
                        'tenant_id' => null,
                        'body_region' => $bodyRegion,
                        'name' => $name,
                        'aliases' => [],
                        'purpose' => $payload['assesses'] ?: $name,
                        'procedure' => $numberedProcedure ?: $name,
                        'disciplines' => ['physio', 'chiro', 'massage'],
                        'status' => AssessmentTest::STATUS_REVIEWED,
                        'reviewed_at' => now(),
                        'sort_order' => (int) ($item['id'] ?? 0),
                    ]));
                    $existingTests->push($createdTest);
                }
                $created++;
                $rows[] = [
                    ($item['id'] ?? '-') . ' ' . $name,
                    'NOT MATCHED (would create)',
                    "img:{$imageExists} / poster:{$posterExists}",
                ];
            }
        }

        $this->table(['tests.json (ID + Name)', 'Matched DB Test (ID | Name [status])', 'Files Exist'], $rows);
        $this->newLine();
        $this->table(
            ['Matched', 'Created', 'Skipped', 'Total'],
            [[$matched, $created, $skipped, count($items)]]
        );

        $withoutImage = AssessmentTest::platform()
            ->whereNull('image_path')
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get(['id', 'name', 'body_region', 'status']);

        $this->newLine();
        $this->info('DB platform tests with NO image_path (' . $withoutImage->count() . '):');
        if ($withoutImage->isNotEmpty()) {
            $this->table(
                ['ID', 'Name', 'Body Region', 'Status'],
                $withoutImage->map(fn ($t) => [$t->id, $t->name, $t->body_region, $t->status])->all()
            );
        }

        if ($dryRun) {
            $this->warn('Dry run enabled — no database changes were written.');
        } else {
            $this->info('Clinical tests import completed.');
        }

        return self::SUCCESS;
    }

    private function resolveBodyRegion(string $region, string $slug): string
    {
        if ($region === 'Elbow & Wrist' && in_array($slug, self::WRIST_HAND_SLUGS, true)) {
            return 'wrist_hand';
        }

        return self::REGION_MAP[$region] ?? 'other';
    }

    private function prefixPath(?string $relativePath): ?string
    {
        if (empty($relativePath)) {
            return null;
        }

        $clean = ltrim(trim($relativePath), '/');

        if (Str::startsWith($clean, self::ASSET_PREFIX)) {
            return $clean;
        }

        return self::ASSET_PREFIX . $clean;
    }

    /**
     * Match an existing platform test using explicit alias map first, then normalized name/alias fallback.
     */
    private function findMatchingTest($tests, string $name, string $slug, string $bodyRegion, array $aliasMap = []): ?AssessmentTest
    {
        // 1. Explicit config('clinical_tests.aliases') map (match by DB slug or exact case-insensitive name)
        $explicitCandidates = array_map(
            fn ($v) => mb_strtolower(trim((string) $v)),
            $aliasMap[$slug] ?? []
        );

        foreach ($tests as $test) {
            $testSlugLower = mb_strtolower((string) $test->slug);
            $testNameLower = mb_strtolower(trim((string) $test->name));

            if ($testSlugLower === mb_strtolower($slug) || $testNameLower === mb_strtolower($name)) {
                return $test;
            }
            if (in_array($testNameLower, $explicitCandidates, true) || in_array($testSlugLower, $explicitCandidates, true)) {
                return $test;
            }
        }

        $targetNorm = $this->normalizeName($name);
        $targetStrict = $this->normalizeName($name, stripParentheticals: false);

        // 2. Normalized name within the same body_region
        foreach ($tests as $test) {
            if ($test->body_region !== $bodyRegion) {
                continue;
            }
            if ($this->normalizeName($test->name, false) === $targetStrict || $this->normalizeName($test->name) === $targetNorm) {
                return $test;
            }
            foreach ((array) ($test->aliases ?? []) as $alias) {
                if ($this->normalizeName((string) $alias) === $targetNorm) {
                    return $test;
                }
            }
        }

        // 3. Normalized name globally (only if unique)
        $globalMatches = $tests->filter(function (AssessmentTest $test) use ($targetNorm, $targetStrict) {
            if ($this->normalizeName($test->name, false) === $targetStrict) {
                return true;
            }
            if ($this->normalizeName($test->name) === $targetNorm) {
                return true;
            }
            foreach ((array) ($test->aliases ?? []) as $alias) {
                if ($this->normalizeName((string) $alias) === $targetNorm) {
                    return true;
                }
            }

            return false;
        });

        if ($globalMatches->count() === 1) {
            return $globalMatches->first();
        }

        return null;
    }

    private function normalizeName(string $value, bool $stripParentheticals = true): string
    {
        $s = mb_strtolower($value);
        if ($stripParentheticals) {
            $s = preg_replace('/\([^)]*\)/', ' ', $s) ?? $s;
        }
        // Remove apostrophes, hyphens, brackets, and non-alphanumeric punctuation
        $s = str_replace(["'", "’", "-", "–", "—", "(", ")", "[", "]"], [' ', ' ', ' ', ' ', ' ', ' ', ' ', ' ', ' '], $s);
        $s = preg_replace('/[^a-z0-9\s]/', ' ', $s) ?? $s;
        // Strip common suffix words "test" and "sign"
        $s = preg_replace('/\b(test|sign)\b/', ' ', $s) ?? $s;
        $s = preg_replace('/\s+/', ' ', trim($s)) ?? trim($s);

        return $s;
    }
}
