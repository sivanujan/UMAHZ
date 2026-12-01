<?php

namespace App\Console\Commands;

use App\Models\AssessmentTest;
use App\Services\TestVideoProcessor;
use Illuminate\Console\Command;
use Illuminate\Support\Str;

class ImportTestVideos extends Command
{
    protected $signature = 'tests:import-videos
        {--mapping=storage/app/test-video-inbox/mapping.csv : Path to the approved mapping CSV}
        {--dry-run : Validate mapping and files without processing or updating the database}';

    protected $description = 'Import demonstration videos into the Assessment Test Library from an approved mapping CSV.';

    public function handle(TestVideoProcessor $processor): int
    {
        $mappingOption = (string) $this->option('mapping');
        $mappingPath = $this->resolvePath($mappingOption);
        $dryRun = (bool) $this->option('dry-run');

        if (! is_file($mappingPath)) {
            $this->error("Mapping CSV not found: {$mappingPath}");

            return self::FAILURE;
        }

        $handle = fopen($mappingPath, 'rb');
        if ($handle === false) {
            $this->error("Unable to open mapping CSV: {$mappingPath}");

            return self::FAILURE;
        }

        $header = fgetcsv($handle);
        if (! is_array($header) || count($header) < 2) {
            fclose($handle);
            $this->error('Mapping CSV is empty or invalid.');

            return self::FAILURE;
        }

        $header = array_map(fn ($col) => trim((string) $col), $header);
        $testsBySlug = AssessmentTest::platform()
            ->get()
            ->keyBy(fn (AssessmentTest $t) => Str::slug($t->name));
        $testsByName = AssessmentTest::platform()
            ->get()
            ->keyBy(fn (AssessmentTest $t) => mb_strtolower(trim($t->name)));

        $inboxDir = dirname($mappingPath);
        $summaryRows = [];
        $hasErrors = false;

        while (($row = fgetcsv($handle)) !== false) {
            if ($row === [null] || count($row) === 0) {
                continue;
            }

            $assoc = [];
            foreach ($header as $idx => $col) {
                $assoc[$col] = isset($row[$idx]) ? trim((string) $row[$idx]) : '';
            }

            $file = $assoc['file'] ?? '';
            $slug = $assoc['proposed_test_slug'] ?? '';
            $name = $assoc['proposed_test_name'] ?? '';

            if ($file === '') {
                continue;
            }

            if ($slug === '' || in_array($slug, ['skip', 'skip-duplicate'], true) || in_array($name, ['skip', 'skip-duplicate'], true)) {
                $summaryRows[] = [$file, $name ?: '-', $slug ?: '-', 'skipped', '-'];
                continue;
            }

            /** @var AssessmentTest|null $test */
            $test = $testsBySlug->get($slug) ?? $testsByName->get(mb_strtolower($name));
            if (! $test) {
                $hasErrors = true;
                $summaryRows[] = [$file, $name ?: '-', $slug, 'error: test not found', '-'];
                continue;
            }

            $sourcePath = $inboxDir.DIRECTORY_SEPARATOR.$file;
            if (! is_file($sourcePath)) {
                $hasErrors = true;
                $summaryRows[] = [$file, $test->name, $slug, 'error: file missing', '-'];
                continue;
            }

            if ($dryRun) {
                $summaryRows[] = [$file, $test->name, $slug, 'would-import', '-'];
                continue;
            }

            $result = $processor->process($sourcePath, $slug);

            $test->update([
                'video_path' => $result['video_path'],
                'poster_path' => $result['poster_path'],
                'video_duration_seconds' => $result['duration_seconds'],
                'video_updated_at' => now(),
            ]);

            $summaryRows[] = [
                $file,
                $test->name,
                $slug,
                'imported',
                $result['duration_seconds'] !== null ? "{$result['duration_seconds']}s" : 'n/a',
            ];
        }

        fclose($handle);

        $this->table(['File', 'Test', 'Slug', 'Status', 'Duration'], $summaryRows);

        if ($dryRun) {
            $this->info('Dry run complete. No files were processed or database rows updated.');
        }

        return $hasErrors ? self::FAILURE : self::SUCCESS;
    }

    private function resolvePath(string $path): string
    {
        if (str_starts_with($path, DIRECTORY_SEPARATOR) || preg_match('/^[A-Za-z]:[\\\\\\/]/', $path) === 1) {
            return $path;
        }

        return base_path($path);
    }
}
