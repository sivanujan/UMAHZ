<?php

namespace App\Services;

use App\Models\AssessmentTest;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Symfony\Component\Process\ExecutableFinder;
use Symfony\Component\Process\Process;

class TestVideoProcessor
{
    public function process(string $sourcePath, string $testSlug): array
    {
        if (! is_file($sourcePath)) {
            throw new RuntimeException("Source video file not found: {$sourcePath}");
        }

        $diskName = config('test_library.media_disk', 'public');
        $disk = Storage::disk($diskName);
        $relativePath = "test-videos/{$testSlug}.mp4";

        $ffmpeg = $this->findBinary('ffmpeg', config('test_library.ffmpeg_binary'));
        $ffprobe = $this->findBinary('ffprobe', config('test_library.ffprobe_binary'));

        $tempOutput = null;
        $fileToStore = $sourcePath;

        if ($ffmpeg !== null) {
            $tempOutput = tempnam(sys_get_temp_dir(), 'umahz_vid_').'.mp4';

            $process = new Process([
                $ffmpeg,
                '-y',
                '-i',
                $sourcePath,
                '-c:v',
                'libx264',
                '-pix_fmt',
                'yuv420p',
                '-crf',
                '26',
                '-preset',
                'veryfast',
                '-an',
                '-movflags',
                '+faststart',
                '-vf',
                "scale='min(1280,iw)':-2",
                $tempOutput,
            ]);
            $process->setTimeout(180);
            $process->run();

            if ($process->isSuccessful() && is_file($tempOutput) && filesize($tempOutput) > 0) {
                $fileToStore = $tempOutput;
            } else {
                Log::warning('TestVideoProcessor: ffmpeg processing failed, falling back to raw copy.', [
                    'source' => $sourcePath,
                    'exit_code' => $process->getExitCode(),
                    'error' => $process->getErrorOutput(),
                ]);
            }
        } else {
            Log::warning('TestVideoProcessor: ffmpeg binary not found, copying video without re-encoding.', [
                'source' => $sourcePath,
                'target' => $relativePath,
            ]);
        }

        $stream = fopen($fileToStore, 'rb');
        if ($stream === false) {
            throw new RuntimeException("Unable to open video file for reading: {$fileToStore}");
        }

        try {
            $disk->put($relativePath, $stream, ['visibility' => 'public']);
        } finally {
            if (is_resource($stream)) {
                fclose($stream);
            }
        }

        $duration = $this->probeDuration($ffprobe, $fileToStore);
        $posterPath = $this->extractAndStorePoster($ffmpeg, $fileToStore, $testSlug, $duration);

        if ($tempOutput !== null && is_file($tempOutput)) {
            @unlink($tempOutput);
        }

        return [
            'video_path' => $relativePath,
            'poster_path' => $posterPath,
            'duration_seconds' => $duration,
        ];
    }

    public function generatePosterFromDisk(string $videoPath, string $testSlug): ?string
    {
        $diskName = config('test_library.media_disk', 'public');
        $disk = Storage::disk($diskName);

        if (! $disk->exists($videoPath)) {
            return null;
        }

        $ffmpeg = $this->findBinary('ffmpeg', config('test_library.ffmpeg_binary'));
        if ($ffmpeg === null) {
            Log::warning('TestVideoProcessor: ffmpeg binary not found, skipping poster generation.', [
                'video_path' => $videoPath,
            ]);

            return null;
        }

        $ffprobe = $this->findBinary('ffprobe', config('test_library.ffprobe_binary'));

        $tempVideo = tempnam(sys_get_temp_dir(), 'umahz_src_').'.mp4';
        $readStream = $disk->readStream($videoPath);
        if ($readStream === false) {
            return null;
        }

        $writeStream = fopen($tempVideo, 'wb');
        if ($writeStream === false) {
            fclose($readStream);

            return null;
        }

        try {
            stream_copy_to_stream($readStream, $writeStream);
        } finally {
            fclose($readStream);
            fclose($writeStream);
        }

        try {
            $duration = $this->probeDuration($ffprobe, $tempVideo);

            return $this->extractAndStorePoster($ffmpeg, $tempVideo, $testSlug, $duration);
        } finally {
            if (is_file($tempVideo)) {
                @unlink($tempVideo);
            }
        }
    }

    /**
     * Remove (and optionally archive) a test's video + poster and clear media columns.
     *
     * @return array{video_moved: bool, poster_moved: bool}
     */
    public function removeFromTest(AssessmentTest $test, bool $archive = false, ?string $archiveDate = null): array
    {
        $disk = Storage::disk(config('test_library.media_disk', 'public'));
        $date = $archiveDate ?: now()->format('Y-m-d');
        $archiveRoot = storage_path("app/test-video-archive/{$date}");

        $videoMoved = false;
        $posterMoved = false;

        if ($archive) {
            if (! empty($test->video_path) && $disk->exists($test->video_path)) {
                $videoMoved = $this->moveFromDiskToArchive($disk, $test->video_path, $archiveRoot);
            }
            if (! empty($test->poster_path) && $disk->exists($test->poster_path)) {
                $posterMoved = $this->moveFromDiskToArchive($disk, $test->poster_path, $archiveRoot);
            }
        } else {
            $this->delete($test->video_path, $test->poster_path);
        }

        $test->update([
            'video_path' => null,
            'poster_path' => null,
            'video_duration_seconds' => null,
            'video_updated_at' => null,
        ]);

        return [
            'video_moved' => $videoMoved,
            'poster_moved' => $posterMoved,
        ];
    }

    public function delete(?string $videoPath, ?string $posterPath = null): void
    {
        $disk = Storage::disk(config('test_library.media_disk', 'public'));

        foreach ([$videoPath, $posterPath] as $path) {
            if (! empty($path) && $disk->exists($path)) {
                $disk->delete($path);
            }
        }
    }

    private function moveFromDiskToArchive($disk, string $relativePath, string $archiveRoot): bool
    {
        $subPath = preg_replace('#^test-videos/#', '', ltrim($relativePath, '/'));
        $targetPath = $archiveRoot.DIRECTORY_SEPARATOR.str_replace('/', DIRECTORY_SEPARATOR, $subPath);
        $targetDir = dirname($targetPath);

        if (! is_dir($targetDir)) {
            mkdir($targetDir, 0775, true);
        }

        $readStream = $disk->readStream($relativePath);
        if ($readStream === false) {
            return false;
        }

        $writeStream = fopen($targetPath, 'wb');
        if ($writeStream === false) {
            fclose($readStream);

            return false;
        }

        try {
            stream_copy_to_stream($readStream, $writeStream);
        } finally {
            fclose($readStream);
            fclose($writeStream);
        }

        $disk->delete($relativePath);

        return true;
    }

    private function extractAndStorePoster(?string $ffmpeg, string $sourceFile, string $testSlug, ?int $duration): ?string
    {
        if ($ffmpeg === null || ! is_file($sourceFile)) {
            return null;
        }

        $seekSecond = ($duration !== null && $duration < 4) ? 1 : 3;
        $tempPoster = tempnam(sys_get_temp_dir(), 'umahz_pos_').'.jpg';

        $process = new Process([
            $ffmpeg,
            '-y',
            '-ss',
            (string) $seekSecond,
            '-i',
            $sourceFile,
            '-frames:v',
            '1',
            '-vf',
            "scale='min(1280,iw)':-2",
            '-q:v',
            '4',
            $tempPoster,
        ]);
        $process->setTimeout(60);
        $process->run();

        if (! $process->isSuccessful() || ! is_file($tempPoster) || filesize($tempPoster) === 0) {
            if (is_file($tempPoster)) {
                @unlink($tempPoster);
            }

            Log::warning('TestVideoProcessor: poster extraction failed.', [
                'source' => $sourceFile,
                'exit_code' => $process->getExitCode(),
            ]);

            return null;
        }

        $posterPath = "test-videos/posters/{$testSlug}.jpg";
        $disk = Storage::disk(config('test_library.media_disk', 'public'));
        $stream = fopen($tempPoster, 'rb');
        if ($stream !== false) {
            try {
                $disk->put($posterPath, $stream, ['visibility' => 'public']);
            } finally {
                fclose($stream);
            }
        }

        @unlink($tempPoster);

        return $posterPath;
    }

    private function findBinary(string $name, mixed $configured): ?string
    {
        if ($configured === false || $configured === '') {
            return null;
        }

        if (is_string($configured)) {
            return is_executable($configured) || is_file($configured) ? $configured : null;
        }

        return (new ExecutableFinder())->find($name);
    }

    private function probeDuration(?string $ffprobe, string $filePath): ?int
    {
        if ($ffprobe === null || ! is_file($filePath)) {
            return null;
        }

        $process = new Process([
            $ffprobe,
            '-v',
            'error',
            '-show_entries',
            'format=duration',
            '-of',
            'default=noprint_wrappers=1:nokey=1',
            $filePath,
        ]);
        $process->setTimeout(30);
        $process->run();

        if (! $process->isSuccessful()) {
            return null;
        }

        $raw = trim($process->getOutput());
        if ($raw === '' || ! is_numeric($raw)) {
            return null;
        }

        $seconds = (int) round((float) $raw);

        return $seconds > 0 ? $seconds : null;
    }
}
