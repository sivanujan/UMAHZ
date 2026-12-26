<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class AcupunctureMeridian extends Model
{
    use HasUuids;

    protected $fillable = [
        'code',
        'slug',
        'name',
        'chinese_name',
        'channel',
        'sort_order',
        'points_count',
        'chart_path',
    ];

    protected $appends = [
        'chart_url',
    ];

    protected function casts(): array
    {
        return [
            'sort_order' => 'integer',
            'points_count' => 'integer',
        ];
    }

    public function points(): HasMany
    {
        return $this->hasMany(AcupuncturePoint::class, 'meridian_id')->orderBy('number');
    }

    public function getChartUrlAttribute(): ?string
    {
        if (empty($this->chart_path)) {
            return null;
        }

        if (Str::startsWith($this->chart_path, ['http://', 'https://'])) {
            return $this->chart_path;
        }

        $clean = ltrim($this->chart_path, '/');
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
}
