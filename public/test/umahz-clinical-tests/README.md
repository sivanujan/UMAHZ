# UMAHZ Clinical Test Library – final assets

All images are original UMAHZ content (no YouTube or third‑party photos).

## Folders
- posters/        Full posters, PNG 1080×1350 (for download / print)
- posters-webp/   Same posters as WebP (use these on the website – much smaller)
- images/         Only the photo of each test (JPG + WebP), so the site can build its own layout / animation
- data/tests.json All text for every test: name, region, assesses, 4 steps, positive, negative, clinical tip, file paths
- component/      React component (TestGuide.jsx + .css) – animated step‑by‑step viewer using tests.json

## Included (26 tests)
01 Valgus Stress · 02 Lachman · 03 Anterior Drawer (Knee) · 04 Posterior Drawer · 05 McMurray
06 Anterior Drawer (Ankle) · 07 Talar Tilt · 08 Squeeze · 09 Thompson · 10 Windlass
11 Spurling · 12 Cervical Distraction · 13 Cervical Flexion‑Rotation · 14 ULTT1
15 Slump · 16 SLR · 17 Crossed SLR · 18 FABER · 19 FADIR · 20 Thomas (Modified) · 22 Ober
23 Empty Can · 24 Hawkins‑Kennedy · 25 Drop Arm · 26 Cozen's · 27 Mill's

## Still to come
21 Trendelenburg · 28 Golfer's Elbow · 29 Phalen's · 30 Tinel's · 31 Finkelstein
32 Frozen Shoulder · 33 Coracoid Pain · 34 Adson's · 35 Scalene Cramp

## Laravel / Inertia setup
1. Copy posters-webp/, posters/, images/ to  public/clinical-tests/  (or storage + `php artisan storage:link`).
2. Seed tests.json into a `clinical_tests` table, or load it directly in the controller and pass to Inertia.
3. Use <TestGuide test={test} basePath="/clinical-tests/" /> on the test page.
   Show it when a test has no video; show the video when one is added later.
