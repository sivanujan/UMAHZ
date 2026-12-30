<?php

namespace Tests\Feature\ClinicalNotes;

use App\Models\Client;
use App\Models\ClinicalNote;
use App\Models\ClinicalNoteTemplate;
use App\Models\PractitionerProfile;
use App\Models\StaffMembership;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ClinicalNoteBodyMapTest extends TestCase
{
    use RefreshDatabase;

    private Tenant $tenant;
    private User $practitionerUser;
    private User $frontDeskUser;
    private StaffMembership $practitionerMembership;
    private Client $client;
    private ClinicalNoteTemplate $template;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tenant = Tenant::create([
            'name' => 'Body Map Clinic',
            'slug' => 'bodymap',
            'subdomain' => 'bodymap',
            'status' => Tenant::STATUS_APPROVED,
            'onboarding_completed_at' => now(),
            'timezone' => 'America/Toronto',
            'email' => 'clinic@bodymap.test',
            'offered_disciplines' => ['physiotherapy', 'acupuncture_tcm'],
        ]);

        app()->instance('current_tenant_id', $this->tenant->id);

        $this->practitionerUser = User::factory()->create([
            'name' => 'Dr. Alex Lee',
            'email' => 'alex@bodymap.test',
            'email_verified_at' => now(),
        ]);

        $this->practitionerMembership = StaffMembership::create([
            'tenant_id' => $this->tenant->id,
            'user_id' => $this->practitionerUser->id,
            'role' => StaffMembership::ROLE_PRACTITIONER,
            'status' => StaffMembership::STATUS_ACTIVE,
        ]);

        PractitionerProfile::create([
            'tenant_id' => $this->tenant->id,
            'staff_membership_id' => $this->practitionerMembership->id,
            'profession' => 'physiotherapy',
            'credentials' => 'PT',
        ]);

        $this->frontDeskUser = User::factory()->create([
            'name' => 'Front Desk',
            'email' => 'desk@bodymap.test',
            'email_verified_at' => now(),
        ]);

        StaffMembership::create([
            'tenant_id' => $this->tenant->id,
            'user_id' => $this->frontDeskUser->id,
            'role' => StaffMembership::ROLE_RECEPTIONIST,
            'status' => StaffMembership::STATUS_ACTIVE,
        ]);

        $this->client = Client::create([
            'tenant_id' => $this->tenant->id,
            'first_name' => 'Sam',
            'last_name' => 'Taylor',
            'email' => 'sam@client.test',
            'phone' => '555-0101',
        ]);

        ClinicalNoteTemplate::ensureDefaultsForTenant($this->tenant->id, ['physiotherapy', 'acupuncture_tcm']);
        $this->template = ClinicalNoteTemplate::where('tenant_id', $this->tenant->id)
            ->where('discipline', 'physiotherapy')
            ->firstOrFail();
    }

    private function samplePoints(): array
    {
        return [
            ['id' => 'pt_1', 'view' => 'front', 'x' => 41.5, 'y' => 22.3, 'note' => 'sharp pain'],
            ['id' => 'pt_2', 'view' => 'back', 'x' => 50.2, 'y' => 60.5, 'note' => null],
        ];
    }

    public function test_autosave_preserves_text_fields_and_saves_body_map(): void
    {
        $note = ClinicalNote::create([
            'tenant_id' => $this->tenant->id,
            'client_id' => $this->client->id,
            'staff_membership_id' => $this->practitionerMembership->id,
            'clinical_note_template_id' => $this->template->id,
            'discipline' => 'physiotherapy',
            'template_name' => $this->template->name,
            'template_version' => 1,
            'schema_snapshot' => $this->template->schema,
            'content' => ['subjective_history' => 'Initial text'],
            'status' => ClinicalNote::STATUS_DRAFT,
        ]);

        $points = $this->samplePoints();

        $response = $this->actingAs($this->practitionerUser)
            ->patchJson("http://bodymap.umahz.test/app/notes/{$note->id}/autosave", [
                'content' => [
                    'subjective_history' => 'Updated subjective complaint',
                    'objective_findings' => 'Limited ROM at 90 degrees',
                    'body_map' => $points,
                ],
            ]);

        $response->assertStatus(200)->assertJson(['success' => true]);

        $note->refresh();
        $this->assertSame('Updated subjective complaint', $note->content['subjective_history']);
        $this->assertSame('Limited ROM at 90 degrees', $note->content['objective_findings']);
        $this->assertSame($points, $note->content['body_map']);
    }

    public function test_store_and_finalize_preserve_text_fields_and_save_body_map(): void
    {
        $points = $this->samplePoints();

        $storeRes = $this->actingAs($this->practitionerUser)
            ->postJson("http://bodymap.umahz.test/app/clients/{$this->client->id}/notes", [
                'clinical_note_template_id' => $this->template->id,
                'content' => [
                    'subjective_history' => 'Store subjective text',
                    'body_map' => $points,
                ],
            ]);

        $storeRes->assertStatus(200)->assertJson(['success' => true]);
        $note = ClinicalNote::findOrFail($storeRes->json('note_id'));
        $this->assertSame('Store subjective text', $note->content['subjective_history']);
        $this->assertSame($points, $note->content['body_map']);

        $finalPoints = [
            ['id' => 'pt_1', 'view' => 'left', 'x' => 30.2, 'y' => 45.8, 'note' => 'numbness'],
        ];

        $finalizeRes = $this->actingAs($this->practitionerUser)
            ->postJson("http://bodymap.umahz.test/app/notes/{$note->id}/finalize", [
                'signer_name' => 'Dr. Alex Lee',
                'signer_credentials' => 'PT',
                'attestation_text' => 'I attest that this record is accurate.',
                'content' => [
                    'subjective_history' => 'Final subjective text',
                    'assessment' => 'Rotator cuff strain',
                    'body_map' => $finalPoints,
                ],
            ]);

        $finalizeRes->assertStatus(200)->assertJson(['success' => true]);
        $note->refresh();
        $this->assertSame(ClinicalNote::STATUS_FINALIZED, $note->status);
        $this->assertSame('Final subjective text', $note->content['subjective_history']);
        $this->assertSame('Rotator cuff strain', $note->content['assessment']);
        $this->assertSame($finalPoints, $note->content['body_map']);
    }

    public function test_invalid_body_map_payloads_return_422_and_leave_note_unchanged(): void
    {
        $initialContent = [
            'subjective_history' => 'Keep this intact',
            'body_map' => $this->samplePoints(),
        ];

        $note = ClinicalNote::create([
            'tenant_id' => $this->tenant->id,
            'client_id' => $this->client->id,
            'staff_membership_id' => $this->practitionerMembership->id,
            'clinical_note_template_id' => $this->template->id,
            'discipline' => 'physiotherapy',
            'template_name' => $this->template->name,
            'template_version' => 1,
            'schema_snapshot' => $this->template->schema,
            'content' => $initialContent,
            'status' => ClinicalNote::STATUS_DRAFT,
        ]);

        // 1. Wrong view
        $this->actingAs($this->practitionerUser)
            ->patchJson("http://bodymap.umahz.test/app/notes/{$note->id}/autosave", [
                'content' => [
                    'subjective_history' => 'Changed',
                    'body_map' => [['id' => 'pt_1', 'view' => 'top', 'x' => 50, 'y' => 50, 'note' => '']],
                ],
            ])
            ->assertStatus(422);

        // 2. x = 101
        $this->actingAs($this->practitionerUser)
            ->patchJson("http://bodymap.umahz.test/app/notes/{$note->id}/autosave", [
                'content' => [
                    'subjective_history' => 'Changed',
                    'body_map' => [['id' => 'pt_1', 'view' => 'front', 'x' => 101, 'y' => 50, 'note' => '']],
                ],
            ])
            ->assertStatus(422);

        // 3. 31 points
        $tooMany = [];
        for ($i = 1; $i <= 31; $i++) {
            $tooMany[] = ['id' => "pt_{$i}", 'view' => 'front', 'x' => 10, 'y' => 10, 'note' => ''];
        }
        $this->actingAs($this->practitionerUser)
            ->patchJson("http://bodymap.umahz.test/app/notes/{$note->id}/autosave", [
                'content' => [
                    'subjective_history' => 'Changed',
                    'body_map' => $tooMany,
                ],
            ])
            ->assertStatus(422);

        // 4. Note of 201 characters
        $this->actingAs($this->practitionerUser)
            ->patchJson("http://bodymap.umahz.test/app/notes/{$note->id}/autosave", [
                'content' => [
                    'subjective_history' => 'Changed',
                    'body_map' => [['id' => 'pt_1', 'view' => 'front', 'x' => 10, 'y' => 10, 'note' => str_repeat('a', 201)]],
                ],
            ])
            ->assertStatus(422);

        // 5. Extra disallowed key
        $this->actingAs($this->practitionerUser)
            ->patchJson("http://bodymap.umahz.test/app/notes/{$note->id}/autosave", [
                'content' => [
                    'subjective_history' => 'Changed',
                    'body_map' => [['id' => 'pt_1', 'view' => 'front', 'x' => 10, 'y' => 10, 'note' => '', 'extra' => 'bad']],
                ],
            ])
            ->assertStatus(422);

        $note->refresh();
        $this->assertSame($initialContent, $note->content);
    }

    public function test_note_without_body_map_still_saves(): void
    {
        $storeRes = $this->actingAs($this->practitionerUser)
            ->postJson("http://bodymap.umahz.test/app/clients/{$this->client->id}/notes", [
                'clinical_note_template_id' => $this->template->id,
                'content' => [
                    'subjective_history' => 'No body map here',
                ],
            ]);

        $storeRes->assertStatus(200)->assertJson(['success' => true]);
        $note = ClinicalNote::findOrFail($storeRes->json('note_id'));
        $this->assertSame(['subjective_history' => 'No body map here'], $note->content);
    }

    public function test_finalized_note_cannot_get_new_points_through_autosave(): void
    {
        $note = ClinicalNote::create([
            'tenant_id' => $this->tenant->id,
            'client_id' => $this->client->id,
            'staff_membership_id' => $this->practitionerMembership->id,
            'clinical_note_template_id' => $this->template->id,
            'discipline' => 'physiotherapy',
            'template_name' => $this->template->name,
            'template_version' => 1,
            'schema_snapshot' => $this->template->schema,
            'content' => ['subjective_history' => 'Signed note'],
            'status' => ClinicalNote::STATUS_FINALIZED,
            'finalized_at' => now(),
            'signed_at' => now(),
        ]);

        $res = $this->actingAs($this->practitionerUser)
            ->patchJson("http://bodymap.umahz.test/app/notes/{$note->id}/autosave", [
                'content' => [
                    'subjective_history' => 'Signed note',
                    'body_map' => $this->samplePoints(),
                ],
            ]);

        $res->assertStatus(403);
        $note->refresh();
        $this->assertArrayNotHasKey('body_map', $note->content);
    }

    public function test_user_who_cannot_view_note_body_does_not_receive_body_map_on_show(): void
    {
        $note = ClinicalNote::create([
            'tenant_id' => $this->tenant->id,
            'client_id' => $this->client->id,
            'staff_membership_id' => $this->practitionerMembership->id,
            'clinical_note_template_id' => $this->template->id,
            'discipline' => 'physiotherapy',
            'template_name' => $this->template->name,
            'template_version' => 1,
            'schema_snapshot' => $this->template->schema,
            'content' => [
                'subjective_history' => 'Confidential clinical note',
                'body_map' => $this->samplePoints(),
            ],
            'status' => ClinicalNote::STATUS_FINALIZED,
            'finalized_at' => now(),
            'signed_at' => now(),
        ]);

        $this->actingAs($this->frontDeskUser)
            ->get("http://bodymap.umahz.test/app/notes/{$note->id}")
            ->assertStatus(200)
            ->assertInertia(fn (Assert $page) => $page
                ->component('ClinicalNotes/Show')
                ->where('note.can_view_body', false)
                ->where('note.content', null)
            );
    }
}
