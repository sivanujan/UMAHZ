<?php

namespace Tests\Feature\Acupuncture;

use App\Models\AcupunctureMeridian;
use App\Models\AcupuncturePoint;
use App\Models\StaffMembership;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AcupunctureAudioTest extends TestCase
{
    use RefreshDatabase;

    private string $tempDir;
    private Tenant $tenant;
    private User $practitioner;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tempDir = storage_path('framework/testing/acu_audio_' . uniqid());
        File::ensureDirectoryExists($this->tempDir . '/audio');

        $this->tenant = Tenant::create([
            'name' => 'Acu Voice Clinic',
            'slug' => 'acu-voice',
            'subdomain' => 'acu-voice',
            'status' => Tenant::STATUS_APPROVED,
            'onboarding_completed_at' => now(),
            'timezone' => 'America/Toronto',
            'email' => 'clinic@acuvoice.test',
        ]);

        $this->practitioner = User::factory()->create([
            'email' => 'practitioner@acuvoice.test',
            'email_verified_at' => now(),
        ]);

        StaffMembership::create([
            'tenant_id' => $this->tenant->id,
            'user_id' => $this->practitioner->id,
            'role' => StaffMembership::ROLE_PRACTITIONER,
            'status' => StaffMembership::STATUS_ACTIVE,
        ]);
    }

    protected function tearDown(): void
    {
        if (File::exists($this->tempDir)) {
            File::deleteDirectory($this->tempDir);
        }
        parent::tearDown();
    }

    public function test_dry_run_attaches_nothing_real_import_attaches_363_and_second_run_is_idempotent(): void
    {
        // Import the real points first so all 363 points exist with exact text
        $this->artisan('acupuncture:import', [
            '--approve-pending' => true,
            '--publish-approved' => true,
        ])->assertExitCode(0);

        // Dry run writes nothing
        $this->artisan('acupuncture:import-audio', ['--dry-run' => true])
            ->expectsOutputToContain('363')
            ->assertExitCode(0);

        $this->assertSame(0, AcupuncturePoint::whereNotNull('audio_path')->count());

        // Real import attaches all 363
        $this->artisan('acupuncture:import-audio')
            ->assertExitCode(0);

        $this->assertSame(363, AcupuncturePoint::whereNotNull('audio_path')->count());

        // Second import changes nothing (363 unchanged)
        $this->artisan('acupuncture:import-audio')
            ->expectsOutputToContain('363')
            ->assertExitCode(0);

        $this->assertSame(363, AcupuncturePoint::whereNotNull('audio_path')->count());
    }

    public function test_missing_mp3_or_unknown_code_stops_import(): void
    {
        $st = AcupunctureMeridian::create([
            'code' => 'ST',
            'slug' => 'stomach',
            'name' => 'Stomach',
            'chinese_name' => '足陽明胃經',
            'sort_order' => 3,
            'points_count' => 45,
        ]);

        AcupuncturePoint::create([
            'meridian_id' => $st->id,
            'code' => 'ST36',
            'slug' => 'st36-zusanli',
            'meridian_code' => 'ST',
            'number' => 36,
            'pinyin' => 'Zusanli',
            'chinese' => '足三里',
            'english' => 'Leg Three Miles',
            'location' => 'Below ST35',
            'uses' => ['Digestion'],
            'review_status' => 'approved',
            'is_published' => true,
        ]);

        // 1. Missing MP3 fails
        $jsonPath = $this->tempDir . '/audio.json';
        File::put($jsonPath, json_encode([
            [
                'code' => 'ST36',
                'file' => 'ST36-missing.mp3',
                'seconds' => 38.5,
                'transcript' => 'Test',
                'source' => [
                    'pinyin' => 'Zusanli',
                    'chinese' => '足三里',
                    'english' => 'Leg Three Miles',
                    'location' => 'Below ST35',
                    'how_to_find' => '',
                    'needle_depth' => '',
                    'needle_angle' => '',
                    'functions' => [],
                    'uses' => ['Digestion'],
                    'cautions' => '',
                ],
            ],
        ]));

        $this->artisan('acupuncture:import-audio', [
            '--json' => $jsonPath,
            '--audio-dir' => $this->tempDir . '/audio',
        ])->assertExitCode(1);

        // 2. Unknown code fails
        File::put($this->tempDir . '/audio/ST99.mp3', 'fake-mp3');
        File::put($jsonPath, json_encode([
            [
                'code' => 'ST99',
                'file' => 'ST99.mp3',
                'seconds' => 10.0,
                'transcript' => 'Test',
                'source' => ['pinyin' => 'Unknown'],
            ],
        ]));

        $this->artisan('acupuncture:import-audio', [
            '--json' => $jsonPath,
            '--audio-dir' => $this->tempDir . '/audio',
        ])->assertExitCode(1);

        $this->assertSame(0, AcupuncturePoint::whereNotNull('audio_path')->count());
    }

    public function test_point_with_different_text_gets_no_voice_and_editing_text_removes_voice_from_page(): void
    {
        $st = AcupunctureMeridian::create([
            'code' => 'ST',
            'slug' => 'stomach',
            'name' => 'Stomach',
            'chinese_name' => '足陽明胃經',
            'sort_order' => 3,
            'points_count' => 45,
        ]);

        $st36 = AcupuncturePoint::create([
            'meridian_id' => $st->id,
            'code' => 'ST36',
            'slug' => 'st36-zusanli',
            'meridian_code' => 'ST',
            'number' => 36,
            'pinyin' => 'Zusanli',
            'chinese' => '足三里',
            'english' => 'Leg Three Miles',
            'location' => 'Below ST35',
            'how_to_find' => 'Four fingers below ST35',
            'needle_depth' => '0.5-1.2 cun',
            'needle_angle' => 'Perpendicular',
            'functions' => ['Tonifies Qi'],
            'uses' => ['Digestion'],
            'cautions' => 'Caution text',
            'review_status' => 'approved',
            'is_published' => true,
        ]);

        $st37 = AcupuncturePoint::create([
            'meridian_id' => $st->id,
            'code' => 'ST37',
            'slug' => 'st37-shangjuxu',
            'meridian_code' => 'ST',
            'number' => 37,
            'pinyin' => 'Shangjuxu',
            'chinese' => '上巨虛',
            'english' => 'Upper Great Hollow',
            'location' => 'Different DB location',
            'uses' => ['Abdominal pain'],
            'review_status' => 'approved',
            'is_published' => true,
        ]);

        File::put($this->tempDir . '/audio/ST36.mp3', 'fake-mp3');
        File::put($this->tempDir . '/audio/ST37.mp3', 'fake-mp3');

        $jsonPath = $this->tempDir . '/audio.json';
        File::put($jsonPath, json_encode([
            [
                'code' => 'ST36',
                'file' => 'ST36.mp3',
                'seconds' => 38.5,
                'transcript' => 'ST36 transcript',
                'source' => [
                    'pinyin' => 'Zusanli',
                    'chinese' => '足三里',
                    'english' => 'Leg Three Miles',
                    'location' => 'Below ST35',
                    'how_to_find' => 'Four fingers below ST35',
                    'needle_depth' => '0.5-1.2 cun',
                    'needle_angle' => 'Perpendicular',
                    'functions' => ['Tonifies Qi'],
                    'uses' => ['Digestion'],
                    'cautions' => 'Caution text',
                ],
            ],
            [
                'code' => 'ST37',
                'file' => 'ST37.mp3',
                'seconds' => 25.0,
                'transcript' => 'ST37 transcript',
                'source' => [
                    'pinyin' => 'Shangjuxu',
                    'chinese' => '上巨虛',
                    'english' => 'Upper Great Hollow',
                    'location' => 'Old location',
                    'how_to_find' => '',
                    'needle_depth' => '',
                    'needle_angle' => '',
                    'functions' => [],
                    'uses' => ['Abdominal pain'],
                    'cautions' => '',
                ],
            ],
        ]));

        $this->artisan('acupuncture:import-audio', [
            '--json' => $jsonPath,
            '--audio-dir' => $this->tempDir . '/audio',
        ])->assertExitCode(0);

        $st36->refresh();
        $st37->refresh();

        $this->assertNotNull($st36->audio_path);
        $this->assertNull($st37->audio_path);

        $baseUrl = 'http://acu-voice.' . config('app.central_domain', 'umahz.test');

        // ST36 has voice on page
        $this->actingAs($this->practitioner)
            ->get("{$baseUrl}/app/acupuncture/points/{$st36->slug}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Acupuncture/Point')
                ->where('point.audio_transcript', 'ST36 transcript')
            );

        // Editing ST36 text removes voice from the page immediately
        $st36->update(['needle_depth' => '1.0-1.5 cun']);

        $this->actingAs($this->practitioner)
            ->get("{$baseUrl}/app/acupuncture/points/{$st36->slug}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Acupuncture/Point')
                ->where('point.audio_url', null)
                ->where('point.audio_transcript', null)
            );
    }

    public function test_unpublished_point_with_audio_still_returns_404(): void
    {
        $st = AcupunctureMeridian::create([
            'code' => 'ST',
            'slug' => 'stomach',
            'name' => 'Stomach',
            'chinese_name' => '足陽明胃經',
            'sort_order' => 3,
            'points_count' => 45,
        ]);

        $unpublished = AcupuncturePoint::create([
            'meridian_id' => $st->id,
            'code' => 'ST41',
            'slug' => 'st41-jiexi',
            'meridian_code' => 'ST',
            'number' => 41,
            'pinyin' => 'Jiexi',
            'chinese' => '解溪',
            'english' => 'Ravine Divide',
            'location' => 'Ankle',
            'audio_path' => 'acupuncture/umahz-acupuncture/audio/ST41.mp3',
            'audio_seconds' => 30.0,
            'audio_transcript' => 'Transcript',
            'review_status' => 'pending',
            'is_published' => false,
        ]);

        $baseUrl = 'http://acu-voice.' . config('app.central_domain', 'umahz.test');

        $this->actingAs($this->practitioner)
            ->get("{$baseUrl}/app/acupuncture/points/{$unpublished->slug}")
            ->assertNotFound();
    }

    public function test_changed_functions_text_removes_voice_from_page(): void
    {
        $st = AcupunctureMeridian::create([
            'code' => 'ST',
            'slug' => 'stomach',
            'name' => 'Stomach',
            'chinese_name' => '足陽明胃經',
            'sort_order' => 3,
            'points_count' => 45,
        ]);

        $st36 = AcupuncturePoint::create([
            'meridian_id' => $st->id,
            'code' => 'ST36',
            'slug' => 'st36-zusanli',
            'meridian_code' => 'ST',
            'number' => 36,
            'pinyin' => 'Zusanli',
            'chinese' => '足三里',
            'english' => 'Leg Three Miles',
            'location' => 'Below ST35',
            'functions' => ['Tonifies Qi', 'Harmonises the stomach'],
            'uses' => ['Digestion'],
            'review_status' => 'approved',
            'is_published' => true,
        ]);

        File::put($this->tempDir . '/audio/ST36.mp3', 'fake-mp3');

        $jsonPath = $this->tempDir . '/audio.json';
        File::put($jsonPath, json_encode([
            [
                'code' => 'ST36',
                'file' => 'ST36.mp3',
                'seconds' => 38.5,
                'transcript' => 'ST36 transcript',
                'source' => [
                    'pinyin' => 'Zusanli',
                    'chinese' => '足三里',
                    'english' => 'Leg Three Miles',
                    'location' => 'Below ST35',
                    'how_to_find' => '',
                    'needle_depth' => '',
                    'needle_angle' => '',
                    'functions' => ['Tonifies Qi', 'Harmonises the stomach'],
                    'uses' => ['Digestion'],
                    'cautions' => '',
                ],
            ],
        ]));

        $this->artisan('acupuncture:import-audio', [
            '--json' => $jsonPath,
            '--audio-dir' => $this->tempDir . '/audio',
        ])->assertExitCode(0);

        $baseUrl = 'http://acu-voice.' . config('app.central_domain', 'umahz.test');

        $this->actingAs($this->practitioner)
            ->get("{$baseUrl}/app/acupuncture/points/{$st36->slug}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Acupuncture/Point')
                ->where('point.audio_transcript', 'ST36 transcript')
            );

        // Changing functions removes voice from the page immediately
        $st36->update(['functions' => ['Tonifies Qi', 'Updated function']]);

        $this->actingAs($this->practitioner)
            ->get("{$baseUrl}/app/acupuncture/points/{$st36->slug}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Acupuncture/Point')
                ->where('point.audio_url', null)
                ->where('point.audio_transcript', null)
            );
    }

    public function test_audio_poster_and_chart_urls_include_content_hash_version(): void
    {
        $realAudio = public_path('acupuncture/umahz-acupuncture/audio/ST36-zusanli.mp3');
        $realPoster = public_path('acupuncture/umahz-acupuncture/posters-webp/ST36-zusanli.webp');
        $realChart = public_path('acupuncture/umahz-acupuncture/charts-webp/ST00-stomach-chart.webp');

        $expectedAudioV = substr((string) md5_file($realAudio), 0, 8);
        $expectedPosterV = substr((string) md5_file($realPoster), 0, 8);
        $expectedChartV = substr((string) md5_file($realChart), 0, 8);

        $st = AcupunctureMeridian::create([
            'code' => 'ST',
            'slug' => 'stomach',
            'name' => 'Stomach',
            'chinese_name' => '足陽明胃經',
            'sort_order' => 3,
            'points_count' => 45,
            'chart_path' => 'acupuncture/umahz-acupuncture/charts-webp/ST00-stomach-chart.webp',
        ]);

        $st36 = AcupuncturePoint::create([
            'meridian_id' => $st->id,
            'code' => 'ST36',
            'slug' => 'st36-zusanli',
            'meridian_code' => 'ST',
            'number' => 36,
            'pinyin' => 'Zusanli',
            'chinese' => '足三里',
            'english' => 'Leg Three Miles',
            'location' => 'Below ST35',
            'poster_path' => 'acupuncture/umahz-acupuncture/posters-webp/ST36-zusanli.webp',
            'audio_path' => 'acupuncture/umahz-acupuncture/audio/ST36-zusanli.mp3',
            'review_status' => 'approved',
            'is_published' => true,
        ]);

        $this->assertSame('/acupuncture/umahz-acupuncture/audio/ST36-zusanli.mp3?v=' . $expectedAudioV, $st36->audio_url);
        $this->assertSame('/acupuncture/umahz-acupuncture/posters-webp/ST36-zusanli.webp?v=' . $expectedPosterV, $st36->poster_url);
        $this->assertSame('/acupuncture/umahz-acupuncture/charts-webp/ST00-stomach-chart.webp?v=' . $expectedChartV, $st->chart_url);
    }
}
