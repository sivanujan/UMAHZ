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

class AcupunctureLibraryTest extends TestCase
{
    use RefreshDatabase;

    private string $tempAssetsDir;
    private Tenant $tenant;
    private User $practitioner;
    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tempAssetsDir = storage_path('framework/testing/acupuncture_' . uniqid());
        File::ensureDirectoryExists($this->tempAssetsDir . '/data');
        File::ensureDirectoryExists($this->tempAssetsDir . '/charts-webp');
        File::ensureDirectoryExists($this->tempAssetsDir . '/posters-webp');

        $this->tenant = Tenant::create([
            'name' => 'Acu Clinic',
            'slug' => 'acu-clinic',
            'subdomain' => 'acu-clinic',
            'status' => Tenant::STATUS_APPROVED,
            'onboarding_completed_at' => now(),
            'timezone' => 'America/Toronto',
            'email' => 'clinic@acu.test',
        ]);

        $this->practitioner = User::factory()->create([
            'email' => 'practitioner@acu.test',
            'email_verified_at' => now(),
        ]);

        StaffMembership::create([
            'tenant_id' => $this->tenant->id,
            'user_id' => $this->practitioner->id,
            'role' => StaffMembership::ROLE_PRACTITIONER,
            'status' => StaffMembership::STATUS_ACTIVE,
        ]);

        $hq = Tenant::create([
            'name' => 'Platform HQ',
            'slug' => 'hq',
            'subdomain' => 'hq',
            'status' => Tenant::STATUS_APPROVED,
        ]);

        $this->admin = User::factory()->create([
            'email' => 'admin@platform.test',
            'email_verified_at' => now(),
        ]);

        StaffMembership::create([
            'tenant_id' => $hq->id,
            'user_id' => $this->admin->id,
            'role' => StaffMembership::ROLE_PLATFORM_ADMIN,
            'status' => StaffMembership::STATUS_ACTIVE,
        ]);
    }

    protected function tearDown(): void
    {
        if (File::exists($this->tempAssetsDir)) {
            File::deleteDirectory($this->tempAssetsDir);
        }
        parent::tearDown();
    }

    private function writeSampleJson(array $meridians, array $points, bool $createImages = true): string
    {
        if ($createImages) {
            foreach ($meridians as $m) {
                File::put($this->tempAssetsDir . '/' . $m['chart'], 'fake-webp');
            }
            foreach ($points as $p) {
                File::put($this->tempAssetsDir . '/' . $p['poster'], 'fake-webp');
            }
        }

        $jsonPath = $this->tempAssetsDir . '/data/points.json';
        File::put($jsonPath, json_encode([
            'version' => '2026-12-24',
            'total_points_planned' => 361,
            'meridians' => $meridians,
            'points' => $points,
        ]));

        return $jsonPath;
    }

    public function test_importer_dry_run_idempotency_missing_image_and_approved_publishing(): void
    {
        $meridians = [
            [
                'code' => 'ST',
                'slug' => 'stomach',
                'name' => 'Stomach',
                'chinese_name' => '足陽明胃經',
                'channel' => 'Foot Yangming',
                'sort_order' => 3,
                'points_count' => 45,
                'chart' => 'charts-webp/ST00.webp',
            ],
            [
                'code' => 'LI',
                'slug' => 'large-intestine',
                'name' => 'Large Intestine',
                'chinese_name' => '手陽明大腸經',
                'channel' => 'Hand Yangming',
                'sort_order' => 2,
                'points_count' => 20,
                'chart' => 'charts-webp/LI00.webp',
            ],
        ];

        $points = [
            [
                'code' => 'ST36',
                'slug' => 'st36-zusanli',
                'meridian' => 'ST',
                'number' => 36,
                'pinyin' => 'Zusanli',
                'chinese' => '足三里',
                'english' => 'Leg Three Miles',
                'location' => 'Below ST35',
                'uses' => ['Digestion', 'Fatigue'],
                'pregnancy_caution' => false,
                'high_risk' => false,
                'do_not_needle' => false,
                'poster' => 'posters-webp/ST36.webp',
                'review_status' => 'approved',
                'review_note' => '',
            ],
            [
                'code' => 'LI11',
                'slug' => 'li11-quchi',
                'meridian' => 'LI',
                'number' => 11,
                'pinyin' => 'Quchi',
                'chinese' => '曲池',
                'english' => 'Pool at the Crook',
                'location' => 'Lateral end of elbow crease',
                'uses' => ['Fever'],
                'pregnancy_caution' => true,
                'high_risk' => false,
                'do_not_needle' => false,
                'poster' => 'posters-webp/LI11.webp',
                'review_status' => 'pending',
                'review_note' => '',
            ],
            [
                'code' => 'LI4',
                'slug' => 'li04-hegu',
                'meridian' => 'LI',
                'number' => 4,
                'pinyin' => 'Hegu',
                'chinese' => '合谷',
                'english' => 'Joining Valley',
                'location' => 'Dorsum of hand',
                'uses' => ['Headache'],
                'pregnancy_caution' => true,
                'high_risk' => false,
                'do_not_needle' => false,
                'poster' => 'posters-webp/LI4.webp',
                'review_status' => 'needs_correction',
                'review_note' => 'Fix dot',
            ],
        ];

        // 1. Missing image fails
        $missingJson = $this->writeSampleJson($meridians, $points, createImages: false);
        $this->artisan('acupuncture:import', [
            '--json' => $missingJson,
            '--assets-dir' => $this->tempAssetsDir,
        ])->assertExitCode(1);

        // 2. Dry run writes nothing
        $jsonPath = $this->writeSampleJson($meridians, $points, createImages: true);
        $this->artisan('acupuncture:import', [
            '--dry-run' => true,
            '--json' => $jsonPath,
            '--assets-dir' => $this->tempAssetsDir,
        ])->assertExitCode(0);
        $this->assertSame(0, AcupunctureMeridian::count());
        $this->assertSame(0, AcupuncturePoint::count());

        // 3. Publish-approved imports all 3 and publishes only approved (ST36)
        $this->artisan('acupuncture:import', [
            '--publish-approved' => true,
            '--json' => $jsonPath,
            '--assets-dir' => $this->tempAssetsDir,
        ])->assertExitCode(0);

        $this->assertSame(2, AcupunctureMeridian::count());
        $this->assertSame(3, AcupuncturePoint::count());
        $this->assertTrue(AcupuncturePoint::where('code', 'ST36')->value('is_published'));
        $this->assertFalse(AcupuncturePoint::where('code', 'LI11')->value('is_published'));
        $this->assertFalse(AcupuncturePoint::where('code', 'LI4')->value('is_published'));

        // 4. Second run creates no duplicates
        $this->artisan('acupuncture:import', [
            '--publish-approved' => true,
            '--json' => $jsonPath,
            '--assets-dir' => $this->tempAssetsDir,
        ])->assertExitCode(0);
        $this->assertSame(2, AcupunctureMeridian::count());
        $this->assertSame(3, AcupuncturePoint::count());

        // 5. Admin approves & publishes LI11; re-import keeps admin decision,
        //    and if ST36 comes back as needs_correction it unpublishes ST36
        $li11 = AcupuncturePoint::where('code', 'LI11')->first();
        $li11->update(['review_status' => 'approved', 'is_published' => true]);

        $points[0]['review_status'] = 'needs_correction';
        $this->writeSampleJson($meridians, $points, createImages: true);

        $this->artisan('acupuncture:import', [
            '--json' => $jsonPath,
            '--assets-dir' => $this->tempAssetsDir,
        ])->assertExitCode(0);

        $li11->refresh();
        $this->assertSame('approved', $li11->review_status);
        $this->assertTrue($li11->is_published);

        $st36 = AcupuncturePoint::where('code', 'ST36')->first();
        $this->assertSame('needs_correction', $st36->review_status);
        $this->assertFalse($st36->is_published);

        // 6. Newly approved point (was pending) gets published by --publish-approved,
        //    while an already-approved point that admin unpublished stays unpublished
        $li11->update(['is_published' => false]);
        $points[1]['review_status'] = 'approved'; // LI11 was approved in DB and switched off by admin
        $points[2]['review_status'] = 'approved'; // LI4 transitions from needs_correction -> approved
        $this->writeSampleJson($meridians, $points, createImages: true);

        $this->artisan('acupuncture:import', [
            '--publish-approved' => true,
            '--json' => $jsonPath,
            '--assets-dir' => $this->tempAssetsDir,
        ])->assertExitCode(0);

        $this->assertFalse($li11->fresh()->is_published);
        $this->assertTrue(AcupuncturePoint::where('code', 'LI4')->value('is_published'));
    }

    public function test_unpublished_point_returns_404_and_prev_next_skip_unpublished(): void
    {
        $st = AcupunctureMeridian::create([
            'code' => 'ST',
            'slug' => 'stomach',
            'name' => 'Stomach',
            'chinese_name' => '足陽明胃經',
            'channel' => 'Foot Yangming',
            'sort_order' => 3,
            'points_count' => 45,
            'chart_path' => 'acupuncture/umahz-acupuncture/charts-webp/ST00-stomach-chart.webp',
        ]);

        $st2 = AcupuncturePoint::create([
            'meridian_id' => $st->id,
            'code' => 'ST2',
            'slug' => 'st02-sibai',
            'meridian_code' => 'ST',
            'number' => 2,
            'pinyin' => 'Sibai',
            'chinese' => '四白',
            'english' => 'Four Whites',
            'location' => 'Below pupil',
            'uses' => ['Eye pain'],
            'review_status' => 'approved',
            'is_published' => true,
        ]);

        $st5 = AcupuncturePoint::create([
            'meridian_id' => $st->id,
            'code' => 'ST5',
            'slug' => 'st05-daying',
            'meridian_code' => 'ST',
            'number' => 5,
            'pinyin' => 'Daying',
            'chinese' => '大迎',
            'english' => 'Great Reception',
            'location' => 'Anterior to angle of mandible',
            'uses' => ['Toothache'],
            'review_status' => 'pending',
            'is_published' => false,
        ]);

        $st10 = AcupuncturePoint::create([
            'meridian_id' => $st->id,
            'code' => 'ST10',
            'slug' => 'st10-shuitu',
            'meridian_code' => 'ST',
            'number' => 10,
            'pinyin' => 'Shuitu',
            'chinese' => '水突',
            'english' => 'Water Prominence',
            'location' => 'Anterior border of SCM',
            'uses' => ['Sore throat'],
            'review_status' => 'approved',
            'is_published' => true,
        ]);

        $baseUrl = 'http://acu-clinic.' . config('app.central_domain', 'umahz.test');

        // Unpublished ST5 returns 404
        $this->actingAs($this->practitioner)
            ->get("{$baseUrl}/app/acupuncture/points/{$st5->slug}")
            ->assertNotFound();

        // ST2's next point skips unpublished ST5 and goes to ST10
        $this->actingAs($this->practitioner)
            ->get("{$baseUrl}/app/acupuncture/points/{$st2->slug}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Acupuncture/Point')
                ->where('point.code', 'ST2')
                ->where('nextPoint.code', 'ST10')
                ->where('previousPoint', null)
            );

        // ST10's previous point skips unpublished ST5 and goes to ST2
        $this->actingAs($this->practitioner)
            ->get("{$baseUrl}/app/acupuncture/points/{$st10->slug}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Acupuncture/Point')
                ->where('point.code', 'ST10')
                ->where('previousPoint.code', 'ST2')
                ->where('nextPoint', null)
            );
    }

    public function test_user_without_permission_is_refused(): void
    {
        $baseUrl = 'http://acu-clinic.' . config('app.central_domain', 'umahz.test');

        // Unauthenticated user is redirected to login
        $this->get("{$baseUrl}/app/acupuncture")->assertRedirect();

        // User from another tenant (no membership in acu-clinic) is forbidden
        $outsider = User::factory()->create(['email_verified_at' => now()]);
        $this->actingAs($outsider)
            ->get("{$baseUrl}/app/acupuncture")
            ->assertForbidden();

        // Non-platform-admin cannot access /admin/acupuncture
        $centralUrl = 'http://' . config('app.central_domain', 'umahz.test');
        $this->actingAs($this->practitioner)
            ->get("{$centralUrl}/admin/acupuncture")
            ->assertForbidden();
    }

    public function test_search_finds_li4_hegu_and_headache_case_insensitively(): void
    {
        $li = AcupunctureMeridian::create([
            'code' => 'LI',
            'slug' => 'large-intestine',
            'name' => 'Large Intestine',
            'chinese_name' => '手陽明大腸經',
            'channel' => 'Hand Yangming',
            'sort_order' => 2,
            'points_count' => 20,
            'chart_path' => 'acupuncture/umahz-acupuncture/charts-webp/LI00-large-intestine-chart.webp',
        ]);

        AcupuncturePoint::create([
            'meridian_id' => $li->id,
            'code' => 'LI4',
            'slug' => 'li04-hegu',
            'meridian_code' => 'LI',
            'number' => 4,
            'pinyin' => 'Hegu',
            'chinese' => '合谷',
            'english' => 'Joining Valley',
            'location' => 'Dorsum of the hand between 1st and 2nd metacarpals',
            'uses' => ['Headache and facial pain', 'Toothache'],
            'pregnancy_caution' => true,
            'high_risk' => false,
            'do_not_needle' => false,
            'review_status' => 'approved',
            'is_published' => true,
        ]);

        $baseUrl = 'http://acu-clinic.' . config('app.central_domain', 'umahz.test');

        foreach (['LI4', 'li4', 'Hegu', 'hegu', 'headache', 'HEADACHE'] as $term) {
            $this->actingAs($this->practitioner)
                ->get("{$baseUrl}/app/acupuncture?search=" . urlencode($term))
                ->assertOk()
                ->assertInertia(fn (Assert $page) => $page
                    ->component('Acupuncture/Index')
                    ->has('points', 1)
                    ->where('points.0.code', 'LI4')
                );
        }
    }

    public function test_admin_publishing_pending_sets_approved_and_blocks_needs_correction(): void
    {
        $lu = AcupunctureMeridian::create([
            'code' => 'LU',
            'slug' => 'lung',
            'name' => 'Lung',
            'chinese_name' => '手太陰肺經',
            'sort_order' => 1,
            'points_count' => 11,
        ]);

        $pending = AcupuncturePoint::create([
            'meridian_id' => $lu->id,
            'code' => 'LU1',
            'slug' => 'lu01-zhongfu',
            'meridian_code' => 'LU',
            'number' => 1,
            'pinyin' => 'Zhongfu',
            'chinese' => '中府',
            'english' => 'Middle Palace',
            'location' => 'Chest',
            'review_status' => 'pending',
            'is_published' => false,
        ]);

        $needsFix = AcupuncturePoint::create([
            'meridian_id' => $lu->id,
            'code' => 'LU2',
            'slug' => 'lu02-yunmen',
            'meridian_code' => 'LU',
            'number' => 2,
            'pinyin' => 'Yunmen',
            'chinese' => '雲門',
            'english' => 'Cloud Gate',
            'location' => 'Chest',
            'review_status' => 'needs_correction',
            'review_note' => 'Fix dot',
            'is_published' => false,
        ]);

        $centralUrl = 'http://' . config('app.central_domain', 'umahz.test');

        $this->actingAs($this->admin)
            ->post("{$centralUrl}/admin/acupuncture/{$pending->id}/toggle-publish", ['is_published' => true])
            ->assertRedirect();

        $pending->refresh();
        $this->assertTrue($pending->is_published);
        $this->assertSame('approved', $pending->review_status);

        $this->actingAs($this->admin)
            ->post("{$centralUrl}/admin/acupuncture/{$needsFix->id}/toggle-publish", ['is_published' => true])
            ->assertSessionHasErrors('publish');

        $needsFix->refresh();
        $this->assertFalse($needsFix->is_published);
    }
}
