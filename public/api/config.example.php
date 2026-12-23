<?php
/**
 * Salin file ini menjadi config.php di folder api/ hosting cPanel Anda.
 * JANGAN commit config.php ke GitHub. File config.php dilindungi .htaccess.
 */
return [
    'db_host' => 'localhost',
    'db_port' => 3306,
    'db_name' => 'username_kinerjaku',
    'db_user' => 'username_dbuser',
    'db_pass' => 'GANTI_DENGAN_PASSWORD_DB_ANDA',
    // Isi dengan origin persis domain Anda tanpa trailing slash, contoh:
    // 'https://kinerja.domainanda.com'
    'allowed_origin' => '',
    // Masa berlaku sesi login dalam hari
    'session_days' => 14,
];
