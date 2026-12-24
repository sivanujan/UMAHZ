<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('acupuncture_points', function (Blueprint $table) {
            $table->string('audio_path', 500)->nullable()->after('poster_path');
            $table->decimal('audio_seconds', 8, 2)->nullable()->after('audio_path');
            $table->text('audio_transcript')->nullable()->after('audio_seconds');
            $table->json('audio_source')->nullable()->after('audio_transcript');
        });
    }

    public function down(): void
    {
        Schema::table('acupuncture_points', function (Blueprint $table) {
            $table->dropColumn([
                'audio_path',
                'audio_seconds',
                'audio_transcript',
                'audio_source',
            ]);
        });
    }
};
