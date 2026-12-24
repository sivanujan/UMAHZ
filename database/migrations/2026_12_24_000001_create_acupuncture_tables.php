<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('acupuncture_meridians', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('code', 20)->unique();
            $table->string('slug', 100)->unique();
            $table->string('name', 150);
            $table->string('chinese_name', 150);
            $table->string('channel', 150)->nullable();
            $table->integer('sort_order')->default(0)->index();
            $table->integer('points_count')->default(0);
            $table->string('chart_path', 500)->nullable();
            $table->timestamps();
        });

        Schema::create('acupuncture_points', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('meridian_id')->index();
            $table->string('code', 30)->unique();
            $table->string('slug', 150)->unique();
            $table->string('meridian_code', 20)->index();
            $table->integer('number')->index();
            $table->string('pinyin', 150)->index();
            $table->string('chinese', 150);
            $table->string('english', 255);
            $table->string('point_type', 255)->nullable();
            $table->text('location');
            $table->text('how_to_find')->nullable();
            $table->string('needle_depth', 255)->nullable();
            $table->string('needle_angle', 255)->nullable();
            $table->json('uses')->nullable();
            $table->text('cautions')->nullable();
            $table->boolean('pregnancy_caution')->default(false)->index();
            $table->boolean('high_risk')->default(false)->index();
            $table->boolean('do_not_needle')->default(false)->index();
            $table->string('poster_path', 500)->nullable();
            $table->string('review_status', 30)->default('pending')->index();
            $table->text('review_note')->nullable();
            $table->boolean('is_published')->default(false)->index();
            $table->timestamps();

            $table->foreign('meridian_id')
                ->references('id')
                ->on('acupuncture_meridians')
                ->cascadeOnDelete();

            $table->index(['meridian_id', 'number']);
            $table->index(['is_published', 'meridian_code']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('acupuncture_points');
        Schema::dropIfExists('acupuncture_meridians');
    }
};
