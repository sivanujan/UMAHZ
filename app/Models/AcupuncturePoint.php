<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

class AcupuncturePoint extends Model
{
    use HasUuids;

    public const REVIEW_APPROVED = 'approved';
    public const REVIEW_PENDING = 'pending';
    public const REVIEW_NEEDS_CORRECTION = 'needs_correction';

    public const REVIEW_STATUSES = [
        self::REVIEW_APPROVED,
        self::REVIEW_PENDING,
        self::REVIEW_NEEDS_CORRECTION,
    ];

    public const AUDIO_SOURCE_FIELDS = [
        'pinyin',
        'chinese',
        'english',
        'location',
        'how_to_find',
        'needle_depth',
        'needle_angle',
        'functions',
        'uses',
        'cautions',
    ];

    protected $fillable = [
        'meridian_id',
        'code',
        'slug',
        'meridian_code',
        'number',
        'pinyin',
        'chinese',
        'english',
        'point_type',
        'location',
        'how_to_find',
        'needle_depth',
        'needle_angle',
        'functions',
        'uses',
        'cautions',
        'pregnancy_caution',
        'high_risk',
        'do_not_needle',
        'poster_path',
        'audio_path',
        'audio_seconds',
        'audio_transcript',
        'audio_source',
        'review_status',
        'review_note',
        'is_published',
    ];

    protected $appends = [
        'poster_url',
        'audio_url',
    ];

    protected function casts(): array
    {
        return [
            'number' => 'integer',
            'functions' => 'array',
            'uses' => 'array',
            'audio_seconds' => 'float',
            'audio_source' => 'array',
            'pregnancy_caution' => 'boolean',
            'high_risk' => 'boolean',
            'do_not_needle' => 'boolean',
            'is_published' => 'boolean',
        ];
    }

    public function meridian(): BelongsTo
    {
        return $this->belongsTo(AcupunctureMeridian::class, 'meridian_id');
    }

    public function scopePublished(Builder $query): Builder
    {
        return $query->where('is_published', true);
    }

    public function getPosterUrlAttribute(): ?string
    {
        if (empty($this->poster_path)) {
            return null;
        }

        if (Str::startsWith($this->poster_path, ['http://', 'https://'])) {
            return $this->poster_path;
        }

        $clean = ltrim($this->poster_path, '/');
        $url = '/' . $clean;
        $fullPath = public_path($clean);

        if (is_file($fullPath)) {
            $hash = substr((string) md5_file($fullPath), 0, 8);
            if ($hash !== '') {
                $url .= '?v=' . $hash;
            }
        }

        return $url;
    }

    public function getAudioUrlAttribute(): ?string
    {
        if (empty($this->audio_path)) {
            return null;
        }

        if (Str::startsWith($this->audio_path, ['http://', 'https://'])) {
            return $this->audio_path;
        }

        $clean = ltrim($this->audio_path, '/');
        $url = '/' . $clean;
        $fullPath = public_path($clean);

        if (is_file($fullPath)) {
            $hash = substr((string) md5_file($fullPath), 0, 8);
            if ($hash !== '') {
                $url .= '?v=' . $hash;
            }
        }

        return $url;
    }

    /**
     * Compare a source payload (or stored audio_source) field-by-field against this point's current text.
     *
     * @return array<int, string> List of differing field names; empty means identical.
     */
    public function mismatchedAudioFields(?array $source = null): array
    {
        $target = $source ?? $this->audio_source;
        if (! is_array($target)) {
            return ['audio_source'];
        }

        $diffs = [];
        foreach (self::AUDIO_SOURCE_FIELDS as $field) {
            if (in_array($field, ['functions', 'uses'], true)) {
                $dbList = array_values(array_map('strval', $this->{$field} ?? []));
                $srcList = array_values(array_map('strval', $target[$field] ?? []));
                if ($dbList !== $srcList) {
                    $diffs[] = $field;
                }
                continue;
            }

            $dbVal = (string) ($this->{$field} ?? '');
            $srcVal = (string) ($target[$field] ?? '');
            if ($dbVal !== $srcVal) {
                $diffs[] = $field;
            }
        }

        return $diffs;
    }

    public function hasValidAudio(): bool
    {
        return ! empty($this->audio_path)
            && ! empty($this->audio_source)
            && $this->mismatchedAudioFields() === [];
    }
}
