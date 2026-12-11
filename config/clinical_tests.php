<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Clinical Test Video Display Flag
    |--------------------------------------------------------------------------
    |
    | Controls whether demonstration videos are rendered in the clinical test
    | library UI. When false, the animated picture guide (TestGuide) is shown
    | for all tests and no video files are preloaded.
    |
    */
    'show_videos' => (bool) env('CLINICAL_TESTS_SHOW_VIDEOS', false),

    /*
    |--------------------------------------------------------------------------
    | Only Show Tests With Image Guides
    |--------------------------------------------------------------------------
    |
    | When true, the clinical test library (/app/tests) only displays tests
    | that have an image guide (image_path is not null).
    |
    */
    'only_with_images' => (bool) env('CLINICAL_TESTS_ONLY_WITH_IMAGES', true),

    /*
    |--------------------------------------------------------------------------
    | Explicit Slug -> DB Name/Slug Aliases for clinical-tests:import
    |--------------------------------------------------------------------------
    */
    'aliases' => [
        'valgus-stress-test' => ['Valgus Stress Test', 'Valgus Test (Knee)', 'MCL Valgus Stress'],
        'lachman-test' => ['Lachman Test', "Lachman's Test"],
        'anterior-drawer-test-knee' => ['Anterior Drawer Test (Knee)', 'Anterior Drawer (Knee)'],
        'posterior-drawer-test' => ['Posterior Drawer Test', 'Posterior Drawer (Knee)'],
        'mcmurray-test' => ['McMurray Test', "McMurray's Test"],
        'anterior-drawer-test-ankle' => ['Anterior Drawer Test (Ankle)', 'Ankle Anterior Drawer'],
        'talar-tilt-test' => ['Talar Tilt Test', 'Talar Tilt'],
        'squeeze-test-syndesmosis' => ['Squeeze Test', 'Squeeze Test (Syndesmosis)', 'Calf Squeeze Test'],
        'thompson-test' => ['Thompson Test', "Thompson's Test", 'Simmonds-Thompson Test', 'Calf Squeeze (Achilles)'],
        'windlass-test' => ['Windlass Test', 'Windlass Mechanism Test', "Jack's Test"],
        'spurling-test' => ['Spurling Test', "Spurling's Test", 'Foraminal Compression Test'],
        'cervical-distraction-test' => ['Cervical Distraction Test', 'Distraction Test'],
        'cervical-flexion-rotation-test' => ['Cervical Flexion-Rotation Test', 'Flexion Rotation Test', 'CFRT'],
        'upper-limb-tension-test-1' => ['Upper Limb Tension Test 1 (ULTT1)', 'Upper Limb Tension Test 1', 'ULTT1', 'ULTT A', 'Median Nerve ULTT'],
        'slump-test' => ['Slump Test'],
        'straight-leg-raise' => ['Straight Leg Raise (SLR)', 'Straight Leg Raise', 'Straight Leg Raise Test', 'SLR'],
        'crossed-straight-leg-raise' => ['Crossed Straight Leg Raise', 'Crossed SLR', 'Well Leg Raise'],
        'faber-test' => ['FABER Test (Patrick\'s Test)', 'FABER Test', 'FABER', "Patrick's Test", 'Patrick Test'],
        'fadir-test' => ['FADIR Test', 'FADIR', 'Impingement Test (Hip)'],
        'thomas-test' => ['Thomas Test (Modified)', 'Thomas Test', 'Modified Thomas Test'],
        'ober-test' => ['Ober Test', "Ober's Test"],
        'empty-can-test' => ['Empty Can Test (Jobe\'s Test)', 'Empty Can Test', 'Empty Can', "Jobe's Test", 'Jobe Test'],
        'hawkins-kennedy-test' => ['Hawkins-Kennedy Test', 'Hawkins Kennedy', 'Hawkins Test'],
        'drop-arm-test' => ['Drop Arm Test', 'Drop Arm Sign'],
        'cozens-test' => ["Cozen's Test", 'Cozens Test', 'Resisted Wrist Extension Test'],
        'mills-test' => ["Mill's Test", 'Mills Test'],
    ],
];
