<?php

namespace Tests\Feature\TestLibrary;

use App\Models\AssessmentTest;
use App\Models\Client;
use App\Models\StaffMembership;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

class TestLibraryVideoTest extends TestCase
{
    use RefreshDatabase;

    private function createPlatformAdmin(): User
    {
        $tenant = Tenant::create([
            'name' => 'Platform Admin Tenant',
            'slug' => 'platform-admin-'.uniqid(),
            'subdomain' => 'platform-admin-'.uniqid(),
            'timezone' => 'America/Toronto',
            'currency' => 'cad',
            'status' => Tenant::STATUS_APPROVED,
            'onboarding_completed_at' => now(),
        ]);

        $user = User::factory()->create();
        StaffMembership::create([
            'user_id' => $user->id,
            'tenant_id' => $tenant->id,
            'role' => StaffMembership::ROLE_PLATFORM_ADMIN,
            'status' => 'active',
        ]);

        return $user;
    }

    private function createClinicPractitioner(): array
    {
        $tenant = Tenant::create([
            'name' => 'Physio Clinic',
            'slug' => 'physio-clinic',
            'subdomain' => 'physio-clinic',
            'timezone' => 'America/Toronto',
            'currency' => 'cad',
            'status' => Tenant::STATUS_APPROVED,
            'onboarding_completed_at' => now(),
        ]);

        $user = User::factory()->create();
        StaffMembership::create([
            'user_id' => $user->id,
            'tenant_id' => $tenant->id,
            'role' => 'practitioner',
            'status' => 'active',
        ]);

        return [$tenant, $user];
    }

    private function createPlatformTest(string $name = 'Lachman Test'): AssessmentTest
    {
        return AssessmentTest::create([
            'tenant_id' => null,
            'body_region' => 'knee',
            'name' => $name,
            'aliases' => [],
            'purpose' => 'Assess ACL integrity.',
            'procedure' => '1. Flex knee 20-30 degrees. 2. Pull tibia forward.',
            'positive_finding' => 'Soft end feel or increased anterior translation.',
            'disciplines' => ['physio'],
            'status' => AssessmentTest::STATUS_REVIEWED,
        ]);
    }

    public function test_video_url_and_poster_url_accessors_return_null_without_path_and_url_with_path(): void
    {
        Storage::fake('public');
        config(['test_library.media_disk' => 'public']);

        $test = $this->createPlatformTest();
        $this->assertNull($test->video_url);
        $this->assertNull($test->poster_url);

        $test->update([
            'video_path' => 'test-videos/lachman-test.mp4',
            'poster_path' => 'test-videos/posters/lachman-test.jpg',
        ]);
        $test->refresh();

        $this->assertNotNull($test->video_url);
        $this->assertStringContainsString('test-videos/lachman-test.mp4', $test->video_url);
        $this->assertNotNull($test->poster_url);
        $this->assertStringContainsString('test-videos/posters/lachman-test.jpg', $test->poster_url);
    }

    public function test_platform_admin_can_upload_and_remove_test_video(): void
    {
        Storage::fake('public');
        config([
            'test_library.media_disk' => 'public',
            'test_library.ffmpeg_binary' => false,
            'test_library.ffprobe_binary' => false,
        ]);

        $admin = $this->createPlatformAdmin();
        $test = $this->createPlatformTest('Lachman Test');

        $file = UploadedFile::fake()->create('lachman.mp4', 512, 'video/mp4');

        $this->actingAs($admin)
            ->post("http://umahz.test/admin/tests/{$test->id}/video", [
                'video' => $file,
            ])
            ->assertRedirect();

        $test->refresh();
        $this->assertSame('test-videos/lachman-test.mp4', $test->video_path);
        $this->assertNotNull($test->video_updated_at);
        Storage::disk('public')->assertExists('test-videos/lachman-test.mp4');

        $this->actingAs($admin)
            ->delete("http://umahz.test/admin/tests/{$test->id}/video")
            ->assertRedirect();

        $test->refresh();
        $this->assertNull($test->video_path);
        $this->assertNull($test->video_url);
        Storage::disk('public')->assertMissing('test-videos/lachman-test.mp4');
    }

    public function test_clinic_users_cannot_upload_or_remove_test_videos(): void
    {
        Storage::fake('public');
        [, $practitioner] = $this->createClinicPractitioner();
        $test = $this->createPlatformTest('Lachman Test');

        $file = UploadedFile::fake()->create('lachman.mp4', 256, 'video/mp4');

        $this->actingAs($practitioner)
            ->post("http://umahz.test/admin/tests/{$test->id}/video", ['video' => $file])
            ->assertStatus(403);

        $this->actingAs($practitioner)
            ->delete("http://umahz.test/admin/tests/{$test->id}/video")
            ->assertStatus(403);
    }

    public function test_video_upload_validates_mime_type_and_max_size(): void
    {
        Storage::fake('public');
        $admin = $this->createPlatformAdmin();
        $test = $this->createPlatformTest('Lachman Test');

        $invalidType = UploadedFile::fake()->create('notes.txt', 10, 'text/plain');
        $this->actingAs($admin)
            ->post("http://umahz.test/admin/tests/{$test->id}/video", ['video' => $invalidType])
            ->assertSessionHasErrors('video');

        $tooLarge = UploadedFile::fake()->create('huge.mp4', 52000, 'video/mp4');
        $this->actingAs($admin)
            ->post("http://umahz.test/admin/tests/{$test->id}/video", ['video' => $tooLarge])
            ->assertSessionHasErrors('video');
    }

    public function test_import_videos_command_works_without_ffmpeg_and_is_idempotent(): void
    {
        Storage::fake('public');
        config([
            'test_library.media_disk' => 'public',
            'test_library.ffmpeg_binary' => false,
            'test_library.ffprobe_binary' => false,
        ]);

        $test = $this->createPlatformTest('Lachman Test');

        $tempDir = sys_get_temp_dir().DIRECTORY_SEPARATOR.'umahz_import_test_'.uniqid();
        mkdir($tempDir, 0777, true);
        $mp4Path = $tempDir.DIRECTORY_SEPARATOR.'demo.mp4';
        file_put_contents($mp4Path, 'fake-mp4-bytes');

        $csvPath = $tempDir.DIRECTORY_SEPARATOR.'mapping.csv';
        file_put_contents($csvPath, implode("\n", [
            'file,proposed_test_slug,proposed_test_name,confidence,notes',
            'demo.mp4,lachman-test,Lachman Test,high,Clean',
            'dup.mp4,skip-duplicate,skip-duplicate,high,Duplicate',
        ]));

        try {
            $this->artisan('tests:import-videos', ['--mapping' => $csvPath, '--dry-run' => true])
                ->assertExitCode(0);

            $test->refresh();
            $this->assertNull($test->video_path);

            $this->artisan('tests:import-videos', ['--mapping' => $csvPath])
                ->assertExitCode(0);

            $test->refresh();
            $this->assertSame('test-videos/lachman-test.mp4', $test->video_path);
            Storage::disk('public')->assertExists('test-videos/lachman-test.mp4');

            // Idempotent second run
            $this->artisan('tests:import-videos', ['--mapping' => $csvPath])
                ->assertExitCode(0);

            $test->refresh();
            $this->assertSame('test-videos/lachman-test.mp4', $test->video_path);
        } finally {
            @unlink($mp4Path);
            @unlink($csvPath);
            @rmdir($tempDir);
        }
    }

    public function test_clinic_app_tests_page_renders_with_and_without_video_and_hides_drafts(): void
    {
        Storage::fake('public');
        config(['test_library.media_disk' => 'public']);

        [, $practitioner] = $this->createClinicPractitioner();
        $withVideo = $this->createPlatformTest('Lachman Test');
        $withVideo->update([
            'video_path' => 'test-videos/lachman-test.mp4',
            'poster_path' => 'test-videos/posters/lachman-test.jpg',
            'video_duration_seconds' => 10,
        ]);

        $withoutVideo = $this->createPlatformTest('Thompson Test');

        // Draft platform test must never be visible to clinics
        $draftTest = $this->createPlatformTest('Draft Secret Test');
        $draftTest->update(['status' => AssessmentTest::STATUS_DRAFT]);

        $this->actingAs($practitioner)
            ->withoutVite()
            ->get('http://physio-clinic.umahz.test/app/tests')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Tests/Index')
                ->has('tests.data', 2)
                ->where('tests.data.0.slug', 'lachman-test')
                ->where('tests.data.0.video_url', fn ($val) => is_string($val) && str_contains($val, 'test-videos/lachman-test.mp4'))
                ->where('tests.data.0.poster_url', fn ($val) => is_string($val) && str_contains($val, 'test-videos/posters/lachman-test.jpg'))
                ->where('tests.data.1.video_url', null)
                ->where('tests.data.1.poster_url', null)
                ->where('libraryStats.total', 2)
                ->where('libraryStats.with_video', 1)
            );
    }

    public function test_generate_posters_command_handles_missing_ffmpeg_gracefully(): void
    {
        Storage::fake('public');
        config([
            'test_library.media_disk' => 'public',
            'test_library.ffmpeg_binary' => false,
            'test_library.ffprobe_binary' => false,
        ]);

        $test = $this->createPlatformTest('Lachman Test');
        Storage::disk('public')->put('test-videos/lachman-test.mp4', 'fake-mp4');
        $test->update(['video_path' => 'test-videos/lachman-test.mp4']);

        $this->artisan('tests:generate-posters')
            ->assertExitCode(0);

        $test->refresh();
        $this->assertNull($test->poster_path);
        $this->assertNull($test->poster_url);
    }

    public function test_hawkins_dedup_migration_keeps_referenced_row_and_preserves_tenant_tests(): void
    {
        [$tenant, $practitioner] = $this->createClinicPractitioner();
        $membership = StaffMembership::where('user_id', $practitioner->id)->firstOrFail();

        $legacy = AssessmentTest::create([
            'tenant_id' => null,
            'body_region' => 'shoulder',
            'name' => 'Hawkins-Kennedy Impingement Test',
            'purpose' => 'Legacy',
            'procedure' => 'Legacy',
            'positive_finding' => 'Pain',
            'status' => AssessmentTest::STATUS_REVIEWED,
        ]);

        $csv = AssessmentTest::create([
            'tenant_id' => null,
            'body_region' => 'shoulder',
            'name' => 'Hawkins-Kennedy Test',
            'purpose' => 'CSV',
            'procedure' => 'CSV',
            'positive_finding' => 'Pain',
            'status' => AssessmentTest::STATUS_DRAFT,
        ]);

        // Tenant-specific test with same name must never be touched
        $tenantCopy = AssessmentTest::create([
            'tenant_id' => $tenant->id,
            'body_region' => 'shoulder',
            'name' => 'Hawkins-Kennedy Impingement Test',
            'purpose' => 'Clinic',
            'procedure' => 'Clinic',
            'positive_finding' => 'Pain',
            'status' => AssessmentTest::STATUS_REVIEWED,
        ]);

        $client = Client::create([
            'tenant_id' => $tenant->id,
            'first_name' => 'Jane',
            'last_name' => 'Doe',
            'email' => 'jane@example.com',
        ]);

        $noteId = (string) Str::uuid();
        DB::table('clinical_notes')->insert([
            'id' => $noteId,
            'tenant_id' => $tenant->id,
            'client_id' => $client->id,
            'staff_membership_id' => $membership->id,
            'content' => json_encode(['subjective' => 'Note']),
            'status' => 'draft',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $resultId = (string) Str::uuid();
        DB::table('clinical_note_test_results')->insert([
            'id' => $resultId,
            'tenant_id' => $tenant->id,
            'clinical_note_id' => $noteId,
            'assessment_test_id' => $legacy->id,
            'test_name_snapshot' => $legacy->name,
            'body_region_snapshot' => 'shoulder',
            'side' => 'left',
            'result' => 'positive',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $migration = require database_path('migrations/2026_11_29_000002_deduplicate_hawkins_kennedy_assessment_test.php');
        $migration->up();

        $this->assertNotSoftDeleted('assessment_tests', ['id' => $legacy->id]);
        $this->assertSoftDeleted('assessment_tests', ['id' => $csv->id]);
        $this->assertNotSoftDeleted('assessment_tests', ['id' => $tenantCopy->id]);
        $this->assertDatabaseHas('clinical_note_test_results', [
            'id' => $resultId,
            'assessment_test_id' => $legacy->id,
        ]);
    }

    public function test_hawkins_dedup_migration_keeps_csv_row_when_no_references_and_is_idempotent(): void
    {
        $legacy = AssessmentTest::create([
            'tenant_id' => null,
            'body_region' => 'shoulder',
            'name' => 'Hawkins-Kennedy Impingement Test',
            'purpose' => 'Legacy',
            'procedure' => 'Legacy',
            'positive_finding' => 'Pain',
            'status' => AssessmentTest::STATUS_REVIEWED,
        ]);

        $csv = AssessmentTest::create([
            'tenant_id' => null,
            'body_region' => 'shoulder',
            'name' => 'Hawkins-Kennedy Test',
            'purpose' => 'CSV',
            'procedure' => 'CSV',
            'positive_finding' => 'Pain',
            'status' => AssessmentTest::STATUS_DRAFT,
        ]);

        $migration = require database_path('migrations/2026_11_29_000002_deduplicate_hawkins_kennedy_assessment_test.php');
        $migration->up();

        $this->assertNotSoftDeleted('assessment_tests', ['id' => $csv->id]);
        $this->assertSoftDeleted('assessment_tests', ['id' => $legacy->id]);
        // Must NOT auto-promote status
        $this->assertSame(AssessmentTest::STATUS_DRAFT, $csv->fresh()->status);

        // Running a second time is idempotent
        $migration->up();
        $this->assertNotSoftDeleted('assessment_tests', ['id' => $csv->id]);
        $this->assertSoftDeleted('assessment_tests', ['id' => $legacy->id]);
    }

    public function test_remove_videos_command_archives_files_nulls_fields_and_is_idempotent(): void
    {
        Storage::fake('public');
        config(['test_library.media_disk' => 'public']);

        $test = $this->createPlatformTest('Lachman Test');
        $test->update([
            'video_path' => 'test-videos/lachman-test.mp4',
            'poster_path' => 'test-videos/posters/lachman-test.jpg',
            'video_duration_seconds' => 10,
            'video_updated_at' => now(),
        ]);

        Storage::disk('public')->put('test-videos/lachman-test.mp4', 'video-bytes');
        Storage::disk('public')->put('test-videos/posters/lachman-test.jpg', 'poster-bytes');

        $date = now()->format('Y-m-d');
        $archivedVideo = storage_path("app/test-video-archive/{$date}/lachman-test.mp4");
        $archivedPoster = storage_path("app/test-video-archive/{$date}/posters/lachman-test.jpg");

        try {
            $this->artisan('tests:remove-videos', ['slugs' => ['lachman-test']])
                ->expectsOutputToContain('removed')
                ->assertExitCode(0);

            $test->refresh();
            $this->assertNull($test->video_path);
            $this->assertNull($test->poster_path);
            $this->assertNull($test->video_duration_seconds);
            $this->assertNull($test->video_updated_at);
            $this->assertSame(AssessmentTest::STATUS_REVIEWED, $test->status);
            $this->assertSame('Assess ACL integrity.', $test->purpose);

            Storage::disk('public')->assertMissing('test-videos/lachman-test.mp4');
            Storage::disk('public')->assertMissing('test-videos/posters/lachman-test.jpg');
            $this->assertFileExists($archivedVideo);
            $this->assertFileExists($archivedPoster);

            // Second run is idempotent
            $this->artisan('tests:remove-videos', ['slugs' => ['lachman-test']])
                ->expectsOutputToContain('no video')
                ->assertExitCode(0);
        } finally {
            @unlink($archivedVideo);
            @unlink($archivedPoster);
            @rmdir(dirname($archivedPoster));
            @rmdir(dirname($archivedVideo));
        }
    }

    public function test_remove_videos_dry_run_unknown_slug_and_tenant_isolation(): void
    {
        Storage::fake('public');
        config(['test_library.media_disk' => 'public']);

        [$tenant] = $this->createClinicPractitioner();

        $platformTest = $this->createPlatformTest('Lachman Test');
        $platformTest->update([
            'video_path' => 'test-videos/lachman-test.mp4',
            'poster_path' => 'test-videos/posters/lachman-test.jpg',
            'video_duration_seconds' => 10,
            'video_updated_at' => now(),
        ]);

        // Tenant-specific test with the exact same name/slug
        $tenantTest = AssessmentTest::create([
            'tenant_id' => $tenant->id,
            'body_region' => 'knee',
            'name' => 'Lachman Test',
            'purpose' => 'Clinic custom',
            'procedure' => 'Clinic custom',
            'positive_finding' => 'Pain',
            'video_path' => 'test-videos/clinic-lachman.mp4',
            'poster_path' => 'test-videos/posters/clinic-lachman.jpg',
            'video_duration_seconds' => 8,
            'video_updated_at' => now(),
            'status' => AssessmentTest::STATUS_REVIEWED,
        ]);

        Storage::disk('public')->put('test-videos/lachman-test.mp4', 'video-bytes');
        Storage::disk('public')->put('test-videos/posters/lachman-test.jpg', 'poster-bytes');
        Storage::disk('public')->put('test-videos/clinic-lachman.mp4', 'clinic-video');

        // Dry run changes nothing
        $this->artisan('tests:remove-videos', [
            'slugs' => ['lachman-test', 'does-not-exist'],
            '--dry-run' => true,
        ])
            ->expectsOutputToContain('would remove')
            ->expectsOutputToContain('not found')
            ->assertExitCode(0);

        $platformTest->refresh();
        $this->assertSame('test-videos/lachman-test.mp4', $platformTest->video_path);
        Storage::disk('public')->assertExists('test-videos/lachman-test.mp4');

        // Real run touches platform test only, leaves tenant test intact and ignores unknown slug
        $date = now()->format('Y-m-d');
        $archivedVideo = storage_path("app/test-video-archive/{$date}/lachman-test.mp4");
        $archivedPoster = storage_path("app/test-video-archive/{$date}/posters/lachman-test.jpg");

        try {
            $this->artisan('tests:remove-videos', [
                'slugs' => ['lachman-test', 'does-not-exist'],
            ])
                ->expectsOutputToContain('removed')
                ->expectsOutputToContain('not found')
                ->assertExitCode(0);

            $tenantTest->refresh();
            $this->assertSame('test-videos/clinic-lachman.mp4', $tenantTest->video_path);
            Storage::disk('public')->assertExists('test-videos/clinic-lachman.mp4');
        } finally {
            @unlink($archivedVideo);
            @unlink($archivedPoster);
            @rmdir(dirname($archivedPoster));
            @rmdir(dirname($archivedVideo));
        }
    }

    public function test_test_media_url_includes_version_hash_for_existing_file_and_handles_missing_file(): void
    {
        [$tenant, $practitioner] = $this->createClinicPractitioner();

        $existingTest = AssessmentTest::create([
            'tenant_id' => null,
            'body_region' => 'knee',
            'name' => 'Lachman Test',
            'slug' => 'lachman-test',
            'aliases' => [],
            'purpose' => 'Assess ACL integrity.',
            'procedure' => '1. Flex knee 20-30 degrees.',
            'positive_finding' => 'Soft end feel.',
            'image_path' => 'test/umahz-clinical-tests/images/02-lachman-test.webp',
            'poster_path' => 'test/umahz-clinical-tests/posters-webp/02-lachman-test.webp',
            'poster_png_path' => 'test/umahz-clinical-tests/posters/02-lachman-test.png',
            'disciplines' => ['physio'],
            'status' => AssessmentTest::STATUS_REVIEWED,
        ]);

        $expectedImgHash = substr((string) md5_file(public_path('test/umahz-clinical-tests/images/02-lachman-test.webp')), 0, 8);
        $expectedPosterHash = substr((string) md5_file(public_path('test/umahz-clinical-tests/posters-webp/02-lachman-test.webp')), 0, 8);
        $expectedPngHash = substr((string) md5_file(public_path('test/umahz-clinical-tests/posters/02-lachman-test.png')), 0, 8);

        $this->assertSame('/test/umahz-clinical-tests/images/02-lachman-test.webp?v=' . $expectedImgHash, $existingTest->image_url);
        $this->assertSame('/test/umahz-clinical-tests/posters-webp/02-lachman-test.webp?v=' . $expectedPosterHash, $existingTest->poster_url);
        $this->assertSame('/test/umahz-clinical-tests/posters/02-lachman-test.png?v=' . $expectedPngHash, $existingTest->poster_png_url);
        $this->assertSame('test/umahz-clinical-tests/images/02-lachman-test.webp', $existingTest->getRawOriginal('image_path'));

        $missingTest = AssessmentTest::create([
            'tenant_id' => null,
            'body_region' => 'knee',
            'name' => 'Missing Media Test',
            'slug' => 'missing-media-test',
            'aliases' => [],
            'purpose' => 'Test missing file.',
            'procedure' => '1. Step one.',
            'positive_finding' => 'Positive.',
            'image_path' => 'test/umahz-clinical-tests/images/non-existent-test-file.webp',
            'poster_path' => 'test/umahz-clinical-tests/posters-webp/non-existent-test-file.webp',
            'poster_png_path' => 'test/umahz-clinical-tests/posters/non-existent-test-file.png',
            'disciplines' => ['physio'],
            'status' => AssessmentTest::STATUS_REVIEWED,
        ]);

        $this->assertSame('/test/umahz-clinical-tests/images/non-existent-test-file.webp', $missingTest->image_url);
        $this->assertSame('/test/umahz-clinical-tests/posters-webp/non-existent-test-file.webp', $missingTest->poster_url);
        $this->assertSame('/test/umahz-clinical-tests/posters/non-existent-test-file.png', $missingTest->poster_png_url);

        $this->actingAs($practitioner)
            ->get("http://{$tenant->subdomain}.umahz.test/app/tests")
            ->assertOk();
    }
}
