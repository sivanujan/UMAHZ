<?php

namespace App\Console\Commands;

use App\Models\AssessmentTest;
use App\Services\TestVideoProcessor;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class RemoveTestVideos extends Command
{
    protected $signature = 'tests:remove-videos
        {slugs* : One or more test slugs (e.g. lachman-test)}
        {--dry-run : Preview what would be archived and cleared without modifying files or database}';

    protected $description = 'Archive and remove demonstration videos and posters from specific platform assessment tests.';

    public function handle(TestVideoProcessor $processor): int
    {
        $slugs = array_values(array_unique(array_map(
            fn ($s) => trim((string) $s),
            (array) $this->argument('slugs')
        )));
        $dryRun = (bool) $this->option('dry-run');

        $platformTests = AssessmentTest::platform()
            ->get()
            ->keyBy(fn (AssessmentTest $t) => Str::slug($t->name));

        $disk = Storage::disk(config('test_library.media_disk', 'public'));
        $archiveDate = now()->format('Y-m-d');
        $rows = [];

        foreach ($slugs as $slug) {
            if ($slug === '') {
                continue;
            }

            /** @var AssessmentTest|null $test */
            $test = $platformTests->get($slug);
            if (! $test) {
                $rows[] = [$slug, '-', 'no', 'no', 'not found'];
                continue;
            }

            if (empty($test->video_path) && empty($test->poster_path)) {
                $rows[] = [$slug, $test->name, 'no', 'no', 'no video'];
                continue;
            }

            if ($dryRun) {
                $hasVideoFile = ! empty($test->video_path) && $disk->exists($test->video_path);
                $hasPosterFile = ! empty($test->poster_path) && $disk->exists($test->poster_path);
                $rows[] = [
                    $slug,
                    $test->name,
                    $hasVideoFile ? 'would move' : 'no',
                    $hasPosterFile ? 'would move' : 'no',
                    'would remove',
                ];
                continue;
            }

            $result = $processor->removeFromTest($test, archive: true, archiveDate: $archiveDate);

            $rows[] = [
                $slug,
                $test->name,
                $result['video_moved'] ? 'yes' : 'no',
                $result['poster_moved'] ? 'yes' : 'no',
                'removed',
            ];
        }

        $this->table(['slug', 'test name', 'video moved', 'poster moved', 'status'], $rows);

        if ($dryRun) {
            $this->info('Dry run complete. No files were moved or database rows updated.');
        }

        return self::SUCCESS;
    }
}
