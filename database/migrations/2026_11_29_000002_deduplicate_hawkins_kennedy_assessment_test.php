<?php

use App\Models\AssessmentTest;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

return new class extends Migration
{
    public function up(): void
    {
        DB::transaction(function () {
            $csvTest = AssessmentTest::whereNull('tenant_id')
                ->where('name', 'Hawkins-Kennedy Test')
                ->first();

            $legacyTest = AssessmentTest::whereNull('tenant_id')
                ->where('name', 'Hawkins-Kennedy Impingement Test')
                ->first();

            if (! $csvTest || ! $legacyTest) {
                return;
            }

            $csvRefs = DB::table('clinical_note_test_results')
                ->where('assessment_test_id', $csvTest->id)
                ->count();

            $legacyRefs = DB::table('clinical_note_test_results')
                ->where('assessment_test_id', $legacyTest->id)
                ->count();

            // Keep the row that has references; if neither has any, keep the CSV-named row.
            if ($legacyRefs > 0 && $csvRefs === 0) {
                $kept = $legacyTest;
                $duplicate = $csvTest;
            } else {
                $kept = $csvTest;
                $duplicate = $legacyTest;
            }

            DB::table('clinical_note_test_results')
                ->where('assessment_test_id', $duplicate->id)
                ->update(['assessment_test_id' => $kept->id]);

            if ($duplicate->status === AssessmentTest::STATUS_REVIEWED && $kept->status === AssessmentTest::STATUS_DRAFT) {
                $msg = "WARNING: Kept '{$kept->name}' ({$kept->id}) is 'draft' while deleted duplicate '{$duplicate->name}' ({$duplicate->id}) was 'reviewed'.";
                Log::warning($msg);
                if (app()->runningInConsole()) {
                    echo $msg.PHP_EOL;
                }
            }

            $duplicate->delete();
        });
    }

    public function down(): void
    {
        // No-op: irreversible data deduplication migration.
    }
};
