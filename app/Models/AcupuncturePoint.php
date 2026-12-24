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
        'uses',
        'cautions',
        'pregnancy_caution',
        'high_risk',
        'do_not_needle',
        'poster_path',
        'review_status',
        'review_note',
        'is_published',
    ];

    protected $appends = [
        'poster_url',
    ];

    protected function casts(): array
    {
        return [
            'number' => 'integer',
            'uses' => 'array',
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

        if (Str::startsWith($this->poster_path, ['http://', 'https://', '/'])) {
            return $this->poster_path;
        }

        return '/' . ltrim($this->poster_path, '/');
    }
}
