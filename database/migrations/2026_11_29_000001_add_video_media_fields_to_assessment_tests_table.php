<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('assessment_tests', function (Blueprint $table) {
            $table->string('video_path', 500)->nullable()->after('image_path');
            $table->smallInteger('video_duration_seconds')->nullable()->after('video_path');
            $table->timestamp('video_updated_at')->nullable()->after('video_duration_seconds');
        });
    }

    public function down(): void
    {
        Schema::table('assessment_tests', function (Blueprint $table) {
            $table->dropColumn(['video_path', 'video_duration_seconds', 'video_updated_at']);
        });
    }
};
