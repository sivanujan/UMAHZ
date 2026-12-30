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
            'version' => '2026-12-26',
            'total_points_planned' => 363,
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
                'functions' => ['Harmonises the stomach', 'Tonifies qi'],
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

    public function test_functions_is_imported_and_shown_on_point_page(): void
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
                'functions' => ['Harmonises the stomach', 'Tonifies qi'],
                'uses' => ['Digestion: bloating, poor appetite'],
                'poster' => 'posters-webp/ST36.webp',
                'review_status' => 'approved',
            ],
        ];

        $jsonPath = $this->writeSampleJson($meridians, $points, createImages: true);

        $this->artisan('acupuncture:import', [
            '--publish-approved' => true,
            '--json' => $jsonPath,
            '--assets-dir' => $this->tempAssetsDir,
        ])->assertExitCode(0);

        $st36 = AcupuncturePoint::where('code', 'ST36')->firstOrFail();
        $this->assertSame(['Harmonises the stomach', 'Tonifies qi'], $st36->functions);

        $baseUrl = 'http://acu-clinic.' . config('app.central_domain', 'umahz.test');
        $this->actingAs($this->practitioner)
            ->get("{$baseUrl}/app/acupuncture/points/{$st36->slug}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Acupuncture/Point')
                ->where('point.functions', ['Harmonises the stomach', 'Tonifies qi'])
            );
    }

    public function test_non_standard_codes_m_hn_3_and_ren6_open_sort_and_search_correctly(): void
    {
        $ren = AcupunctureMeridian::create([
            'code' => 'REN',
            'slug' => 'ren-mai',
            'name' => 'Ren Mai',
            'chinese_name' => '任脈',
            'sort_order' => 14,
            'points_count' => 24,
        ]);

        $ex = AcupunctureMeridian::create([
            'code' => 'EX',
            'slug' => 'extra-points',
            'name' => 'Extra Points',
            'chinese_name' => '經外奇穴',
            'sort_order' => 15,
            'points_count' => 2,
        ]);

        $ren6 = AcupuncturePoint::create([
            'meridian_id' => $ren->id,
            'code' => 'REN6',
            'slug' => 'ren06-qihai',
            'meridian_code' => 'REN',
            'number' => 6,
            'pinyin' => 'Qihai',
            'chinese' => '氣海',
            'english' => 'Sea of Qi',
            'location' => 'Lower abdomen',
            'functions' => ['Tonifies original qi'],
            'uses' => ['Fatigue: tiredness'],
            'review_status' => 'approved',
            'is_published' => true,
        ]);

        $ren4 = AcupuncturePoint::create([
            'meridian_id' => $ren->id,
            'code' => 'REN4',
            'slug' => 'ren04-guanyuan',
            'meridian_code' => 'REN',
            'number' => 4,
            'pinyin' => 'Guanyuan',
            'chinese' => '關元',
            'english' => 'Gate of Origin',
            'location' => 'Lower abdomen',
            'functions' => ['Nourishes yin'],
            'uses' => ['Urination: frequent urination'],
            'review_status' => 'approved',
            'is_published' => true,
        ]);

        $yintang = AcupuncturePoint::create([
            'meridian_id' => $ex->id,
            'code' => 'M-HN-3',
            'slug' => 'ex-yintang',
            'meridian_code' => 'EX',
            'number' => 3,
            'pinyin' => 'Yintang',
            'chinese' => '印堂',
            'english' => 'Hall of Impression',
            'location' => 'Between the eyebrows',
            'functions' => ['Calms the mind (shen), settles wind'],
            'uses' => ['Head: forehead headache'],
            'review_status' => 'approved',
            'is_published' => true,
        ]);

        $taiyang = AcupuncturePoint::create([
            'meridian_id' => $ex->id,
            'code' => 'M-HN-9',
            'slug' => 'ex-taiyang',
            'meridian_code' => 'EX',
            'number' => 9,
            'pinyin' => 'Taiyang',
            'chinese' => '太陽',
            'english' => 'Supreme Yang',
            'location' => 'Temple',
            'functions' => ['Clears head and eyes'],
            'uses' => ['Head: temple headache'],
            'review_status' => 'approved',
            'is_published' => true,
        ]);

        $baseUrl = 'http://acu-clinic.' . config('app.central_domain', 'umahz.test');

        // Open M-HN-3 and REN6 directly
        $this->actingAs($this->practitioner)
            ->get("{$baseUrl}/app/acupuncture/points/{$yintang->slug}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Acupuncture/Point')
                ->where('point.code', 'M-HN-3')
                ->where('nextPoint.code', 'M-HN-9')
            );

        $this->actingAs($this->practitioner)
            ->get("{$baseUrl}/app/acupuncture/points/{$ren6->slug}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Acupuncture/Point')
                ->where('point.code', 'REN6')
                ->where('previousPoint.code', 'REN4')
            );

        // Sort order on Extra Points and Ren Mai pages
        $this->actingAs($this->practitioner)
            ->get("{$baseUrl}/app/acupuncture/meridians/ren-mai")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Acupuncture/Meridian')
                ->where('points.0.code', 'REN4')
                ->where('points.1.code', 'REN6')
            );

        $this->actingAs($this->practitioner)
            ->get("{$baseUrl}/app/acupuncture/meridians/extra-points")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Acupuncture/Meridian')
                ->where('points.0.code', 'M-HN-3')
                ->where('points.1.code', 'M-HN-9')
            );

        // Search by code, pinyin, and functions
        foreach (['M-HN-3', 'Yintang', 'REN6', 'original qi'] as $term) {
            $this->actingAs($this->practitioner)
                ->get("{$baseUrl}/app/acupuncture?search=" . urlencode($term))
                ->assertOk()
                ->assertInertia(fn (Assert $page) => $page
                    ->component('Acupuncture/Index')
                    ->has('points', 1)
                );
        }
    }

    public function test_approve_pending_flag_and_preservation_of_approved_points(): void
    {
        $meridians = [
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
                'code' => 'LI1',
                'slug' => 'li01-shangyang',
                'meridian' => 'LI',
                'number' => 1,
                'pinyin' => 'Shangyang',
                'chinese' => '商陽',
                'english' => 'Merchant Yang',
                'location' => 'Index finger',
                'functions' => ['Clears heat'],
                'uses' => ['Toothache'],
                'poster' => 'posters-webp/LI1.webp',
                'review_status' => 'approved',
            ],
            [
                'code' => 'LI2',
                'slug' => 'li02-erjian',
                'meridian' => 'LI',
                'number' => 2,
                'pinyin' => 'Erjian',
                'chinese' => '二間',
                'english' => 'Second Space',
                'location' => 'Index finger',
                'functions' => ['Clears heat'],
                'uses' => ['Sore throat'],
                'poster' => 'posters-webp/LI2.webp',
                'review_status' => 'pending',
            ],
            [
                'code' => 'LI3',
                'slug' => 'li03-sanjian',
                'meridian' => 'LI',
                'number' => 3,
                'pinyin' => 'Sanjian',
                'chinese' => '三間',
                'english' => 'Third Space',
                'location' => 'Hand',
                'functions' => ['Clears heat'],
                'uses' => ['Eye pain'],
                'poster' => 'posters-webp/LI3.webp',
                'review_status' => 'needs_correction',
            ],
        ];

        $jsonPath = $this->writeSampleJson($meridians, $points, createImages: true);

        // Without --approve-pending: LI1 is approved & published; LI2 stays pending; LI3 stays needs_correction
        $this->artisan('acupuncture:import', [
            '--publish-approved' => true,
            '--json' => $jsonPath,
            '--assets-dir' => $this->tempAssetsDir,
        ])->assertExitCode(0);

        $this->assertSame('approved', AcupuncturePoint::where('code', 'LI1')->value('review_status'));
        $this->assertTrue(AcupuncturePoint::where('code', 'LI1')->value('is_published'));
        $this->assertSame('pending', AcupuncturePoint::where('code', 'LI2')->value('review_status'));
        $this->assertFalse(AcupuncturePoint::where('code', 'LI2')->value('is_published'));
        $this->assertSame('needs_correction', AcupuncturePoint::where('code', 'LI3')->value('review_status'));
        $this->assertFalse(AcupuncturePoint::where('code', 'LI3')->value('is_published'));

        // Re-import without --approve-pending when LI1 is 'pending' in JSON: must NOT downgrade or unpublish LI1
        $points[0]['review_status'] = 'pending';
        $this->writeSampleJson($meridians, $points, createImages: true);

        $this->artisan('acupuncture:import', [
            '--publish-approved' => true,
            '--json' => $jsonPath,
            '--assets-dir' => $this->tempAssetsDir,
        ])->assertExitCode(0);

        $this->assertSame('approved', AcupuncturePoint::where('code', 'LI1')->value('review_status'));
        $this->assertTrue(AcupuncturePoint::where('code', 'LI1')->value('is_published'));

        // With --approve-pending --publish-approved: LI2 is approved & published; LI3 (needs_correction) is untouched
        $this->artisan('acupuncture:import', [
            '--approve-pending' => true,
            '--publish-approved' => true,
            '--json' => $jsonPath,
            '--assets-dir' => $this->tempAssetsDir,
        ])->assertExitCode(0);

        $this->assertSame('approved', AcupuncturePoint::where('code', 'LI2')->value('review_status'));
        $this->assertTrue(AcupuncturePoint::where('code', 'LI2')->value('is_published'));
        $this->assertSame('needs_correction', AcupuncturePoint::where('code', 'LI3')->value('review_status'));
        $this->assertFalse(AcupuncturePoint::where('code', 'LI3')->value('is_published'));
    }

    public function test_search_normalizes_codes_and_ranks_exact_code_first(): void
    {
        $li = AcupunctureMeridian::create([
            'code' => 'LI',
            'slug' => 'large-intestine',
            'name' => 'Large Intestine',
            'chinese_name' => '手陽明大腸經',
            'channel' => 'Hand Yangming',
            'sort_order' => 2,
            'points_count' => 20,
        ]);

        $ex = AcupunctureMeridian::create([
            'code' => 'EX',
            'slug' => 'extra-points',
            'name' => 'Extra Points',
            'chinese_name' => '經外奇穴',
            'sort_order' => 15,
            'points_count' => 2,
        ]);

        foreach ([
            ['code' => 'LI1', 'slug' => 'li01-shangyang', 'number' => 1, 'pinyin' => 'Shangyang', 'english' => 'Merchant Yang'],
            ['code' => 'LI4', 'slug' => 'li04-hegu', 'number' => 4, 'pinyin' => 'Hegu', 'english' => 'Joining Valley'],
            ['code' => 'LI10', 'slug' => 'li10-shousanli', 'number' => 10, 'pinyin' => 'Shousanli', 'english' => 'Arm Three Miles'],
            ['code' => 'LI11', 'slug' => 'li11-quchi', 'number' => 11, 'pinyin' => 'Quchi', 'english' => 'Pool at the Crook'],
            ['code' => 'LI14', 'slug' => 'li14-binao', 'number' => 14, 'pinyin' => 'Binao', 'english' => 'Upper Arm'],
        ] as $p) {
            AcupuncturePoint::create([
                'meridian_id' => $li->id,
                'code' => $p['code'],
                'slug' => $p['slug'],
                'meridian_code' => 'LI',
                'number' => $p['number'],
                'pinyin' => $p['pinyin'],
                'chinese' => '穴',
                'english' => $p['english'],
                'location' => 'Arm/Hand',
                'review_status' => 'approved',
                'is_published' => true,
            ]);
        }

        AcupuncturePoint::create([
            'meridian_id' => $ex->id,
            'code' => 'M-HN-3',
            'slug' => 'ex-yintang',
            'meridian_code' => 'EX',
            'number' => 3,
            'pinyin' => 'Yintang',
            'chinese' => '印堂',
            'english' => 'Hall of Impression',
            'location' => 'Between the eyebrows',
            'review_status' => 'approved',
            'is_published' => true,
        ]);

        // Unpublished LI40 must never appear
        AcupuncturePoint::create([
            'meridian_id' => $li->id,
            'code' => 'LI19',
            'slug' => 'li19-kouheliao',
            'meridian_code' => 'LI',
            'number' => 19,
            'pinyin' => 'Kouheliao',
            'chinese' => '口禾髎',
            'english' => 'Mouth Grain Crevice',
            'location' => 'Face',
            'review_status' => 'pending',
            'is_published' => false,
        ]);

        $baseUrl = 'http://acu-clinic.' . config('app.central_domain', 'umahz.test');

        foreach (['LI4', 'li 4', 'LI-4', 'LI.4', 'LI04', 'li 04'] as $term) {
            $this->actingAs($this->practitioner)
                ->get("{$baseUrl}/app/acupuncture?search=" . urlencode($term))
                ->assertOk()
                ->assertInertia(fn (Assert $page) => $page
                    ->component('Acupuncture/Index')
                    ->has('points', 1)
                    ->where('points.0.code', 'LI4')
                );
        }

        // Exact code match comes first: LI1 before LI10..LI14 (and unpublished LI19 is excluded)
        $this->actingAs($this->practitioner)
            ->get("{$baseUrl}/app/acupuncture?search=LI1")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Acupuncture/Index')
                ->has('points', 4)
                ->where('points.0.code', 'LI1')
                ->where('points.1.code', 'LI10')
                ->where('points.2.code', 'LI11')
                ->where('points.3.code', 'LI14')
            );

        // M-HN codes still work with spaces, dots, hyphens, leading zeros
        foreach (['M-HN-3', 'm hn 3', 'M.HN.03', 'mhn3'] as $term) {
            $this->actingAs($this->practitioner)
                ->get("{$baseUrl}/app/acupuncture?search=" . urlencode($term))
                ->assertOk()
                ->assertInertia(fn (Assert $page) => $page
                    ->component('Acupuncture/Index')
                    ->has('points', 1)
                    ->where('points.0.code', 'M-HN-3')
                );
        }
    }

    public function test_search_supports_full_meridian_names_aliases_and_meridian_alone(): void
    {
        $meridianDefs = [
            ['code' => 'LI', 'slug' => 'large-intestine', 'name' => 'Large Intestine', 'sort' => 2, 'point_code' => 'LI4', 'num' => 4, 'pinyin' => 'Hegu'],
            ['code' => 'HT', 'slug' => 'heart', 'name' => 'Heart', 'sort' => 5, 'point_code' => 'HT7', 'num' => 7, 'pinyin' => 'Shenmen'],
            ['code' => 'BL', 'slug' => 'bladder', 'name' => 'Bladder', 'sort' => 7, 'point_code' => 'BL40', 'num' => 40, 'pinyin' => 'Weizhong'],
            ['code' => 'KI', 'slug' => 'kidney', 'name' => 'Kidney', 'sort' => 8, 'point_code' => 'KI3', 'num' => 3, 'pinyin' => 'Taixi'],
            ['code' => 'PC', 'slug' => 'pericardium', 'name' => 'Pericardium', 'sort' => 9, 'point_code' => 'PC6', 'num' => 6, 'pinyin' => 'Neiguan'],
            ['code' => 'SJ', 'slug' => 'sanjiao', 'name' => 'Sanjiao', 'sort' => 10, 'point_code' => 'SJ5', 'num' => 5, 'pinyin' => 'Waiguan'],
            ['code' => 'GB', 'slug' => 'gall-bladder', 'name' => 'Gall Bladder', 'sort' => 11, 'point_code' => 'GB34', 'num' => 34, 'pinyin' => 'Yanglingquan', 'functions' => ['Spreads Liver qi']],
            ['code' => 'LR', 'slug' => 'liver', 'name' => 'Liver', 'sort' => 12, 'point_code' => 'LR3', 'num' => 3, 'pinyin' => 'Taichong'],
            ['code' => 'DU', 'slug' => 'du-mai', 'name' => 'Du Mai', 'sort' => 13, 'point_code' => 'DU20', 'num' => 20, 'pinyin' => 'Baihui'],
            ['code' => 'REN', 'slug' => 'ren-mai', 'name' => 'Ren Mai', 'sort' => 14, 'point_code' => 'REN6', 'num' => 6, 'pinyin' => 'Qihai'],
        ];

        foreach ($meridianDefs as $def) {
            $m = AcupunctureMeridian::create([
                'code' => $def['code'],
                'slug' => $def['slug'],
                'name' => $def['name'],
                'chinese_name' => '經',
                'sort_order' => $def['sort'],
                'points_count' => 10,
            ]);

            AcupuncturePoint::create([
                'meridian_id' => $m->id,
                'code' => $def['point_code'],
                'slug' => strtolower($def['point_code']) . '-' . strtolower($def['pinyin']),
                'meridian_code' => $def['code'],
                'number' => $def['num'],
                'pinyin' => $def['pinyin'],
                'chinese' => '穴',
                'english' => $def['pinyin'],
                'location' => 'Body',
                'functions' => $def['functions'] ?? [],
                'review_status' => 'approved',
                'is_published' => true,
            ]);
        }

        $baseUrl = 'http://acu-clinic.' . config('app.central_domain', 'umahz.test');

        $cases = [
            'Liver 3' => 'LR3',
            'Large Intestine 4' => 'LI4',
            'LV 3' => 'LR3',
            'Liv3' => 'LR3',
            'UB 40' => 'BL40',
            'KD 3' => 'KI3',
            'HE 7' => 'HT7',
            'H 7' => 'HT7',
            'P 6' => 'PC6',
            'TE 5' => 'SJ5',
            'TB 5' => 'SJ5',
            'TW 5' => 'SJ5',
            'GV 20' => 'DU20',
            'CV 6' => 'REN6',
            'RN 6' => 'REN6',
        ];

        foreach ($cases as $query => $expectedCode) {
            $this->actingAs($this->practitioner)
                ->get("{$baseUrl}/app/acupuncture?search=" . urlencode($query))
                ->assertOk()
                ->assertInertia(fn (Assert $page) => $page
                    ->component('Acupuncture/Index')
                    ->has('points', 1)
                    ->where('points.0.code', $expectedCode)
                );
        }

        // Meridian name alone ("Liver") shows Liver points as well as text matches (GB34 mentions Liver qi)
        $this->actingAs($this->practitioner)
            ->get("{$baseUrl}/app/acupuncture?search=Liver")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Acupuncture/Index')
                ->has('points', 2)
                ->where('points.0.code', 'GB34')
                ->where('points.1.code', 'LR3')
            );
    }

    public function test_search_matches_multiple_words_in_any_order_and_respects_filters(): void
    {
        $bl = AcupunctureMeridian::create([
            'code' => 'BL',
            'slug' => 'bladder',
            'name' => 'Bladder',
            'chinese_name' => '足太陽膀胱經',
            'sort_order' => 7,
            'points_count' => 67,
        ]);

        AcupuncturePoint::create([
            'meridian_id' => $bl->id,
            'code' => 'BL23',
            'slug' => 'bl23-shenshu',
            'meridian_code' => 'BL',
            'number' => 23,
            'pinyin' => 'Shenshu',
            'chinese' => '腎俞',
            'english' => 'Kidney Shu',
            'location' => 'Lower back',
            'functions' => ['Tonifies the Kidneys'],
            'uses' => ['Lower back pain and sciatica'],
            'pregnancy_caution' => false,
            'high_risk' => false,
            'review_status' => 'approved',
            'is_published' => true,
        ]);

        AcupuncturePoint::create([
            'meridian_id' => $bl->id,
            'code' => 'BL60',
            'slug' => 'bl60-kunlun',
            'meridian_code' => 'BL',
            'number' => 60,
            'pinyin' => 'Kunlun',
            'chinese' => '昆侖',
            'english' => 'Kunlun Mountains',
            'location' => 'Ankle',
            'functions' => ['Clears heat'],
            'uses' => ['Upper back stiffness'],
            'pregnancy_caution' => true,
            'high_risk' => false,
            'review_status' => 'approved',
            'is_published' => true,
        ]);

        $baseUrl = 'http://acu-clinic.' . config('app.central_domain', 'umahz.test');

        // "pain back" matches BL23 ("back pain") even in reversed order
        $this->actingAs($this->practitioner)
            ->get("{$baseUrl}/app/acupuncture?search=" . urlencode('pain back'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Acupuncture/Index')
                ->has('points', 1)
                ->where('points.0.code', 'BL23')
            );

        // Combining search with pregnancy_caution filter excludes BL23
        $this->actingAs($this->practitioner)
            ->get("{$baseUrl}/app/acupuncture?search=" . urlencode('pain back') . '&pregnancy_caution=1')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Acupuncture/Index')
                ->where('hasActiveFilters', true)
                ->has('points', 0)
            );
    }
}
