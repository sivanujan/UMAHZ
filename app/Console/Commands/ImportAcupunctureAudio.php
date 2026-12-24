<?php

namespace App\Console\Commands;

use App\Models\AcupuncturePoint;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

class ImportAcupunctureAudio extends Command
{
    protected $signature = 'acupuncture:import-audio
        {--dry-run : Preview audio import without writing to the database}
        {--json= : Optional path to audio.json}
        {--audio-dir= : Optional directory containing MP3 files}';

    protected $description = 'Import acupuncture point voice recordings from public/acupuncture/umahz-acupuncture/data/audio.json';

    private const AUDIO_PREFIX = 'acupuncture/umahz-acupuncture/audio/';

    public function handle(): int
    {
        $jsonPath = $this->option('json')
            ?: public_path('acupuncture/umahz-acupuncture/data/audio.json');

        $audioDir = $this->option('audio-dir')
            ? rtrim((string) $this->option('audio-dir'), '/\\')
            : public_path('acupuncture/umahz-acupuncture/audio');

        if (! File::exists($jsonPath)) {
            $this->error("audio.json not found at: {$jsonPath}");

            return self::FAILURE;
        }

        $entries = json_decode(File::get($jsonPath), true);
        if (! is_array($entries)) {
            $this->error('Invalid JSON in audio.json: expected a JSON array.');

            return self::FAILURE;
        }

        // Phase 1: Validate all entries before writing anything
        $seenCodes = [];
        $pointCodes = [];

        foreach ($entries as $idx => $entry) {
            if (! is_array($entry)) {
                $this->error("Invalid entry at index {$idx}: expected an object.");

                return self::FAILURE;
            }

            $code = trim((string) ($entry['code'] ?? ''));
            $file = ltrim(trim((string) ($entry['file'] ?? '')), '/\\');
            $transcript = (string) ($entry['transcript'] ?? '');
            $source = $entry['source'] ?? null;

            if ($code === '' || $file === '' || ! isset($entry['seconds']) || $transcript === '' || ! is_array($source)) {
                $this->error("Invalid entry at index {$idx} ({$code}): missing required fields (code, file, seconds, transcript, source).");

                return self::FAILURE;
            }

            if (isset($seenCodes[$code])) {
                $this->error("Duplicate point code in audio.json: {$code}");

                return self::FAILURE;
            }
            $seenCodes[$code] = true;
            $pointCodes[] = $code;

            $mp3Full = $audioDir . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $file);
            if (! File::exists($mp3Full)) {
                $this->error("Missing MP3 file for {$code}: {$mp3Full}");

                return self::FAILURE;
            }
        }

        $pointsByCode = AcupuncturePoint::whereIn('code', $pointCodes)->get()->keyBy('code');

        foreach ($pointCodes as $code) {
            if (! $pointsByCode->has($code)) {
                $this->error("Unknown point code in audio.json (not found in database): {$code}");

                return self::FAILURE;
            }
        }

        // Phase 2: Compare source text field-by-field and apply (unless --dry-run)
        $dryRun = (bool) $this->option('dry-run');
        $attached = 0;
        $skipped = 0;
        $unchanged = 0;
        $mismatches = [];

        $process = function () use ($entries, $pointsByCode, $dryRun, &$attached, &$skipped, &$unchanged, &$mismatches) {
            foreach ($entries as $entry) {
                $code = trim((string) $entry['code']);
                $file = ltrim(trim((string) $entry['file']), '/\\');
                $seconds = round((float) $entry['seconds'], 2);
                $transcript = (string) $entry['transcript'];
                $source = $entry['source'];

                /** @var AcupuncturePoint $point */
                $point = $pointsByCode->get($code);
                $diffs = $point->mismatchedAudioFields($source);

                if ($diffs !== []) {
                    $skipped++;
                    $mismatches[] = [$code, implode(', ', $diffs)];

                    if (! $dryRun && ($point->audio_path !== null || $point->audio_seconds !== null || $point->audio_transcript !== null || $point->audio_source !== null)) {
                        $point->update([
                            'audio_path' => null,
                            'audio_seconds' => null,
                            'audio_transcript' => null,
                            'audio_source' => null,
                        ]);
                    }
                    continue;
                }

                $audioPath = Str::startsWith($file, self::AUDIO_PREFIX)
                    ? $file
                    : self::AUDIO_PREFIX . $file;

                $attached++;

                $isSame = $point->audio_path === $audioPath
                    && round((float) ($point->audio_seconds ?? -1), 2) === $seconds
                    && $point->audio_transcript === $transcript
                    && $point->audio_source === $source;

                if ($isSame) {
                    $unchanged++;
                    continue;
                }

                if (! $dryRun) {
                    $point->update([
                        'audio_path' => $audioPath,
                        'audio_seconds' => $seconds,
                        'audio_transcript' => $transcript,
                        'audio_source' => $source,
                    ]);
                }
            }
        };

        if ($dryRun) {
            $process();
        } else {
            DB::transaction($process);
        }

        if ($mismatches !== []) {
            $this->warn('Skipped points due to text mismatch:');
            $this->table(['Code', 'Differing Fields'], $mismatches);
        }

        $this->table(
            ['Total', 'Attached', 'Skipped (text mismatch)', 'Unchanged'],
            [[count($entries), $attached, $skipped, $unchanged]]
        );

        if ($dryRun) {
            $this->warn('Dry run enabled — no database changes were written.');
        } else {
            $this->info('Acupuncture audio import completed.');
        }

        return self::SUCCESS;
    }
}
