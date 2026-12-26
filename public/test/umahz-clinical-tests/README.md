# UMAHZ Clinical Test Library – final assets

All images are original UMAHZ content (no YouTube or third‑party photos).

## Folders
- posters/        Full posters, PNG 1080×1350 (for download / print)
- posters-webp/   Same posters as WebP (use these on the website – much smaller)
- images/         Only the photo of each test (JPG + WebP), so the site can build its own layout / animation
- data/tests.json All text for every test: name, region, assesses, 4 steps, positive, negative, clinical tip, file paths
- component/      React component (TestGuide.jsx + .css) – animated step‑by‑step viewer using tests.json

## Included (125 tests)
Tests 1–38 are the original set. Tests 39–94 added ankle, elbow and wrist, hip, lumbar spine, and cervical spine. Tests 95–125 add 12 knee tests and 19 shoulder tests.

## Laravel / Inertia setup
1. Copy posters-webp/, posters/, images/ to  public/clinical-tests/  (or storage + `php artisan storage:link`).
2. Seed tests.json into a `clinical_tests` table, or load it directly in the controller and pass to Inertia.
3. Use <TestGuide test={test} basePath="/clinical-tests/" /> on the test page.
   Show it when a test has no video; show the video when one is added later.
