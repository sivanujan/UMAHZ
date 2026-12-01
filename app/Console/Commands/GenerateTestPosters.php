<?php

namespace App\Console\Commands;

use App\Models\AssessmentTest;
use App\Services\TestVideoProcessor;
use Illuminate\Console\Command;
use Illuminate\Support\Str;

class GenerateTestPosters extends Command
{
    protected $signature = 'tests:generate-posters {--force : Regenerate posters even if poster_path is already set}';

    protected $description = 'Generate JPG poster thumbnails (~3s frame) for assessment tests that already have a video.';

    public function handle(TestVideoProcessor $processor): int
    {
        $force = (bool) $this->option('force');

        $tests = AssessmentTest::whereNotNull('video_path')
            ->orderBy('name')
            ->get();

        $rows = [];

        foreach ($tests as $test) {
            if (! $force && ! empty($test->poster_path)) {
                $rows[] = [$test->name, $test->poster_path, 'skipped'];
                continue;
            }

            $posterPath = $processor->generatePosterFromDisk($test->video_path, Str::slug($test->name));

            if ($posterPath !== null) {
                $test->update(['poster_path' => $posterPath]);
                $rows[] = [$test->name, $posterPath, 'generated'];
            } else {
                $rows[] = [$test->name, '-', 'skipped (no ffmpeg or missing video)'];
            }
        }

        $this->table(['Test', 'Poster Path', 'Status'], $rows);

        return self::SUCCESS;
    }
}
