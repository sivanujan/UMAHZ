<?php

namespace App\Services;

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

        if ($tempOutput !== null && is_file($tempOutput)) {
            @unlink($tempOutput);
        }

        return [
            'video_path' => $relativePath,
            'duration_seconds' => $duration,
        ];
    }

    public function delete(?string $videoPath): void
    {
        if (empty($videoPath)) {
            return;
        }

        $disk = Storage::disk(config('test_library.media_disk', 'public'));
        if ($disk->exists($videoPath)) {
            $disk->delete($videoPath);
        }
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
