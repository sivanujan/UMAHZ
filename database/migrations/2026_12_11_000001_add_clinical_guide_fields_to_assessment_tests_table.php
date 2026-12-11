<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('assessment_tests', function (Blueprint $table) {
            if (! Schema::hasColumn('assessment_tests', 'slug')) {
                $table->string('slug', 255)->nullable()->index()->after('name');
            }
            if (! Schema::hasColumn('assessment_tests', 'region')) {
                $table->string('region', 100)->nullable()->index()->after('body_region');
            }
            if (! Schema::hasColumn('assessment_tests', 'assesses')) {
                $table->text('assesses')->nullable()->after('purpose');
            }
            if (! Schema::hasColumn('assessment_tests', 'steps')) {
                $table->json('steps')->nullable()->after('procedure');
            }
            if (! Schema::hasColumn('assessment_tests', 'negative_finding')) {
                $table->text('negative_finding')->nullable()->after('positive_finding');
            }
            if (! Schema::hasColumn('assessment_tests', 'clinical_tip')) {
                $table->text('clinical_tip')->nullable()->after('interpretation_notes');
            }
            if (! Schema::hasColumn('assessment_tests', 'poster_png_path')) {
                $table->string('poster_png_path', 500)->nullable()->after('poster_path');
            }
            if (! Schema::hasColumn('assessment_tests', 'hotspots')) {
                $table->json('hotspots')->nullable()->after('poster_png_path');
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('assessment_tests', function (Blueprint $table) {
            $columns = array_values(array_filter([
                'slug',
                'region',
                'assesses',
                'steps',
                'negative_finding',
                'clinical_tip',
                'poster_png_path',
                'hotspots',
            ], fn (string $col) => Schema::hasColumn('assessment_tests', $col)));

            if ($columns !== []) {
                $table->dropColumn($columns);
            }
        });
    }
};
