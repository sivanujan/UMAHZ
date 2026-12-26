<?php

namespace Tests\Feature\ClinicalNotes;

use App\Models\AssessmentTest;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

class ClinicalTestsImportTest extends TestCase
{
    use RefreshDatabase;

    private string $tempJsonPath;

    protected function setUp(): void
    {
        parent::setUp();
        $this->tempJsonPath = storage_path('framework/testing/clinical_tests_' . uniqid() . '.json');
        File::ensureDirectoryExists(dirname($this->tempJsonPath));
    }

    protected function tearDown(): void
    {
        if (File::exists($this->tempJsonPath)) {
            File::delete($this->tempJsonPath);
        }
        parent::tearDown();
    }

    public function test_import_aborts_with_error_when_two_json_tests_match_same_db_row(): void
    {
        AssessmentTest::create([
            'tenant_id' => null,
            'body_region' => 'shoulder',
            'name' => 'Hawkins-Kennedy Test',
            'slug' => 'hawkins-kennedy-test',
            'aliases' => ['Hawkins Test'],
            'purpose' => 'Assess impingement',
            'procedure' => '1. Flex shoulder',
            'positive_finding' => 'Pain',
            'status' => AssessmentTest::STATUS_REVIEWED,
        ]);

        File::put($this->tempJsonPath, json_encode([
            [
                'id' => 1,
                'name' => 'Hawkins-Kennedy Test',
                'slug' => 'hawkins-kennedy-test',
                'region' => 'Shoulder',
                'assesses' => 'Subacromial impingement',
                'steps' => ['Flex shoulder'],
                'positive' => 'Pain',
                'negative' => 'No pain',
                'tip' => 'Tip',
            ],
            [
                'id' => 2,
                'name' => 'Hawkins Test',
                'slug' => 'hawkins-test-dup',
                'region' => 'Shoulder',
                'assesses' => 'Subacromial impingement',
                'steps' => ['Flex shoulder'],
                'positive' => 'Pain',
                'negative' => 'No pain',
                'tip' => 'Tip',
            ],
        ]));

        $this->artisan('clinical-tests:import', ['--json' => $this->tempJsonPath])
            ->expectsOutputToContain('Collision detected')
            ->assertExitCode(1);
    }

    public function test_import_maps_elbow_and_wrist_tests_into_separate_body_regions(): void
    {
        File::put($this->tempJsonPath, json_encode([
            [
                'id' => 26,
                'name' => "Cozen's Test",
                'slug' => 'cozens-test',
                'region' => 'Elbow & Wrist',
                'assesses' => 'Lateral epicondylitis',
                'steps' => ['Extend wrist against resistance'],
                'positive' => 'Lateral elbow pain',
                'negative' => 'No pain',
                'tip' => '',
            ],
            [
                'id' => 52,
                'name' => 'Watson Test (Scaphoid Shift)',
                'slug' => 'watson-test-scaphoid-shift',
                'region' => 'Elbow & Wrist',
                'assesses' => 'Scapholunate instability',
                'steps' => ['Apply pressure to scaphoid tubercle'],
                'positive' => 'Painful clunk',
                'negative' => 'No clunk',
                'tip' => '',
            ],
            [
                'id' => 54,
                'name' => "Froment's Paper Sign",
                'slug' => 'froments-paper-sign',
                'region' => 'Elbow & Wrist',
                'assesses' => 'Ulnar nerve palsy',
                'steps' => ['Pinch paper'],
                'positive' => 'Thumb IP flexion',
                'negative' => 'Flat thumb',
                'tip' => '',
            ],
        ]));

        $this->artisan('clinical-tests:import', ['--json' => $this->tempJsonPath])
            ->assertExitCode(0);

        $this->assertSame('elbow', AssessmentTest::where('slug', 'cozens-test')->value('body_region'));
        $this->assertSame('wrist_hand', AssessmentTest::where('slug', 'watson-test-scaphoid-shift')->value('body_region'));
        $this->assertSame('wrist_hand', AssessmentTest::where('slug', 'froments-paper-sign')->value('body_region'));
    }

    public function test_second_import_creates_no_duplicates_and_preserves_existing_uuid(): void
    {
        $existing = AssessmentTest::create([
            'tenant_id' => null,
            'body_region' => 'knee',
            'name' => 'Lachman Test',
            'slug' => 'lachman-test',
            'purpose' => 'ACL',
            'procedure' => '1. Pull tibia',
            'positive_finding' => 'Laxity',
            'status' => AssessmentTest::STATUS_REVIEWED,
        ]);

        File::put($this->tempJsonPath, json_encode([
            [
                'id' => 2,
                'name' => 'Lachman Test',
                'slug' => 'lachman-test',
                'region' => 'Knee',
                'assesses' => 'ACL integrity',
                'steps' => ['Flex knee 20-30 deg', 'Pull tibia anteriorly'],
                'positive' => 'Soft end-feel',
                'negative' => 'Firm end-feel',
                'tip' => 'Relax hamstrings',
            ],
            [
                'id' => 39,
                'name' => "Morton's Test",
                'slug' => 'mortons-test',
                'region' => 'Ankle & Foot',
                'assesses' => 'Interdigital neuroma',
                'steps' => ['Squeeze metatarsal heads'],
                'positive' => 'Sharp pain',
                'negative' => 'No pain',
                'tip' => '',
            ],
        ]));

        $this->artisan('clinical-tests:import', ['--json' => $this->tempJsonPath])
            ->assertExitCode(0);
        $this->artisan('clinical-tests:import', ['--json' => $this->tempJsonPath])
            ->assertExitCode(0);

        $this->assertSame(2, AssessmentTest::platform()->count());
        $this->assertSame($existing->id, AssessmentTest::where('slug', 'lachman-test')->value('id'));
    }

    public function test_importing_real_125_test_file_twice_creates_no_duplicates(): void
    {
        $this->artisan('clinical-tests:import')
            ->assertExitCode(0);

        $this->assertSame(125, AssessmentTest::platform()->count());
        $firstIds = AssessmentTest::platform()->orderBy('slug')->pluck('id', 'slug')->all();

        $this->artisan('clinical-tests:import')
            ->assertExitCode(0);

        $this->assertSame(125, AssessmentTest::platform()->count());
        $secondIds = AssessmentTest::platform()->orderBy('slug')->pluck('id', 'slug')->all();
        $this->assertSame($firstIds, $secondIds);
    }
}
