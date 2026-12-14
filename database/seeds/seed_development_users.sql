-- seed_development_users.sql
-- DEVELOPMENT / DEMO USERS ONLY — DO NOT RUN IN PRODUCTION
-- Password for all development accounts: MandiriCC#2026!

WITH
    reg AS (SELECT id FROM regions WHERE code = 'REG-07'),
    r_super AS (SELECT id FROM roles WHERE code = 'SUPER_ADMIN'),
    r_area  AS (SELECT id FROM roles WHERE code = 'AREA_ADMIN'),
    r_branch AS (SELECT id FROM roles WHERE code = 'BRANCH_USER')
INSERT INTO users (
    employee_id, username, email, full_name, title,
    password_hash, role_id, region_id, area_id, branch_id
)
SELECT
    v.employee_id, v.username, v.email, v.full_name, v.title,
    v.password_hash, v.role_id, reg.id, a.id, b.id
FROM reg
CROSS JOIN (
    SELECT 'EMP-DEV-000' AS employee_id, 'admin' AS username, 'admin@bankmandiri.co.id' AS email,
           'Regional Admin (Dev)' AS full_name, 'Super Admin — Region VII / Jawa 2' AS title,
           'scrypt$901e121d294c27b194ef4ee7499d822e$299c5acb666d35b5245516e90c4e93a787aa1fe663e118f798c484a563ff2d8a9cbac5c0eb417d8b593fef292652b628fabd1ff1ff0add04c215cd63673c07b5' AS password_hash,
           (SELECT id FROM r_super) AS role_id, NULL::VARCHAR AS area_code, NULL::VARCHAR AS branch_code
    UNION ALL
    SELECT 'EMP-R7-001' AS employee_id, 'rbm.region7' AS username, 'rbm.region7@bankmandiri.co.id' AS email,
           'Farell Elghifari Pratama' AS full_name, 'Relationship Business Manager CC — Region VII' AS title,
           'scrypt$9d44a2ab558c7844ee0d329862e7a52d$4073d66760ff260312d3fadfe7580a89e19b162eb9b694997346a9d98f9286406795f0728380ef188a45aee23f7762b414d8a9a49629ecb6f1c4df1435fbe64d' AS password_hash,
           (SELECT id FROM r_super) AS role_id, NULL::VARCHAR AS area_code, NULL::VARCHAR AS branch_code
    UNION ALL
    SELECT 'EMP-SMP-001', 'admin.smp', 'admin.smp@bankmandiri.co.id', 'Nadia Kusuma', 'Area CC Coordinator — 135 Semarang Pemuda',
           'scrypt$6ece7c0530958832db8550c99f55c50a$d3c844cb56ebe17c895e6170e59d42290477bfbf0c83b06aa5bbdbf3f771281c686e4f7738c097144ffc7d9429174d9d363e27b73b4452bfbe9f277c9df182d7',
           (SELECT id FROM r_area), '135', NULL
    UNION ALL
    SELECT 'EMP-SPH-001', 'admin.sph', 'admin.sph@bankmandiri.co.id', 'Dimas Prakoso', 'Area CC Coordinator — 136 Semarang Pahlawan',
           'scrypt$c91aaa573c53e39fe19de3dbbe312ae6$085cfe7b8e764e7e2757a2ec8dedb8374c03c25a834ecd1ff5204e52638d0b160b7429a0afe5c7fc18c96d561d5f7a82d90e5120ab4968d84cf41d802b21f036',
           (SELECT id FROM r_area), '136', NULL
    UNION ALL
    SELECT 'EMP-YOG-001', 'admin.yog', 'admin.yog@bankmandiri.co.id', 'Sekar Ayu Larasati', 'Area CC Coordinator — 137 Yogyakarta',
           'scrypt$1b0f3c61fb658bba3c5670984d6394f6$76fdc3e6709ace52bfb5c36afa987e368772c1302e27b9bdde8b7b4887e5722a354fad23ce44bc7d3c2f83bbdec937e357eb70521f6c8de50eaf08b46cfa758f',
           (SELECT id FROM r_area), '137', NULL
    UNION ALL
    SELECT 'EMP-SOL-001', 'admin.sol', 'admin.sol@bankmandiri.co.id', 'Bima Santoso', 'Area CC Coordinator — 138 Solo',
           'scrypt$3dfcbc6db03bea507ebb9f66381bc71b$29cdea8930a9486e9bed821442d17ecce2e4dd4059966190c74fdf8363f516540d74aa2694583730ce2b30041df669beaacfd46fe35ae3cc99114dac989c1f54',
           (SELECT id FROM r_area), '138', NULL
    UNION ALL
    SELECT 'EMP-TEG-001', 'admin.teg', 'admin.teg@bankmandiri.co.id', 'Rizky Maulana', 'Area CC Coordinator — 139 Tegal',
           'scrypt$3036170b8e09e048db3d091572a703da$79e6e58f2af933d2dcd795e88c5a0d20e78c998cfc7bd5ac0288745f4a28150df07be7b3e4d9517cda2bbefd111814418f4c19b9608e826cb8fa347a53777123',
           (SELECT id FROM r_area), '139', NULL
    UNION ALL
    SELECT 'EMP-PWT-001', 'admin.pwt', 'admin.pwt@bankmandiri.co.id', 'Agung Budi Santoso', 'Area CC Coordinator — 180 Purwokerto',
           'scrypt$3036170b8e09e048db3d091572a703da$79e6e58f2af933d2dcd795e88c5a0d20e78c998cfc7bd5ac0288745f4a28150df07be7b3e4d9517cda2bbefd111814418f4c19b9608e826cb8fa347a53777123',
           (SELECT id FROM r_area), '180', NULL
    UNION ALL
    SELECT 'EMP-KUD-001', 'admin.kud', 'admin.kud@bankmandiri.co.id', 'Putri Rahmawati', 'Area CC Coordinator — 184 Kudus',
           'scrypt$126e4afae1043f852fc3df950b775eed$e5396a1b7610d2cfa02bdb402d8354247961ee889b50b8e45d55590c80806f2e058ca65c9ab474d7fdf3d51b474d051370a45735416690bccbafc443169d9937',
           (SELECT id FROM r_area), '184', NULL
    UNION ALL
    SELECT 'EMP-MAG-001', 'admin.mag', 'admin.mag@bankmandiri.co.id', 'Wahyu Hidayat', 'Area CC Coordinator — 185 Magelang',
           'scrypt$ab4c60003871d6f7b0274e13a15c00be$0ef84c272b9fc10275e8fd9daaa8b5a1c99056b1c00c5e44ce4f06126d9690bf816e6db16b1b84bf9a077a6e9bde8d0bab85cbcf7971770eaf9ab9daa0406508',
           (SELECT id FROM r_area), '185', NULL
    UNION ALL
    SELECT 'EMP-YOG-B01', 'branch.yog.sudirman', 'branch.yog@bankmandiri.co.id', 'Galih Permana', 'Relationship Manager — KC Yogyakarta Sudirman',
           'scrypt$ec7336d128d839c8ac420622273ff464$e33343c23ae24a85de2d64556dba97f5d477485e0f0ba49fa2894660c4de99a13c92770217462ba84a991c2ed7cbcd0ef226c1b30afbce825201b2e2dd934d53',
           (SELECT id FROM r_branch), '137', 'KC-137-01'
    UNION ALL
    SELECT 'EMP-SMP-B01', 'branch.smp.pemuda', 'branch.smp@bankmandiri.co.id', 'Tania Maharani', 'Relationship Manager — KC Semarang Pemuda',
           'scrypt$ef43f098649a6f2a01e3e20bb4a12c39$48c459b1f54874266d19d2ab447efbd79d29918f345a990bcca1bbe32a9508115b9d441f4fc6991b992784e9f38f3e0a0a0602c2d632cb62440fe9ae061938d8',
           (SELECT id FROM r_branch), '135', 'KC-135-01'
) v
LEFT JOIN areas a ON a.code = v.area_code
LEFT JOIN branches b ON b.code = v.branch_code
ON CONFLICT (username) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    title = EXCLUDED.title,
    role_id = EXCLUDED.role_id,
    area_id = EXCLUDED.area_id,
    branch_id = EXCLUDED.branch_id;
