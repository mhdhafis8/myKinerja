<?php
declare(strict_types=1);

/**
 * KinerjaKu ASN — PHP REST API (PDO MySQL/MariaDB)
 * Dirancang untuk shared hosting cPanel (tanpa Node.js).
 * Semua kueri menggunakan PDO prepared statements dan otorisasi ketat per user_id.
 */

const COOKIE_NAME = 'kinerjaku_session';
const CSRF_HEADER_VALUE = 'KinerjaKu';

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: strict-origin-when-cross-origin');
header('Cache-Control: no-store, no-cache, must-revalidate');

set_exception_handler(function (Throwable $e): void {
    error_log('KinerjaKu API Error: ' . $e->getMessage());
    if (!headers_sent()) {
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
    }
    echo json_encode([
        'ok' => false,
        'error' => 'Terjadi kesalahan internal server API. Periksa error_log di cPanel untuk detail teknis.',
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
});

function jsonResponse(int $status, array $payload): void {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fail(int $status, string $message): void {
    jsonResponse($status, ['ok' => false, 'error' => $message]);
}

$configPath = __DIR__ . '/config.php';
if (!file_exists($configPath)) {
    fail(503, 'File api/config.php belum dibuat. Salin api/config.example.php menjadi api/config.php dan isi kredensial MySQL Anda.');
}

/** @var array<string, mixed> $config */
$config = require $configPath;
$allowedOrigin = rtrim((string)($config['allowed_origin'] ?? ''), '/');
$requestOrigin = isset($_SERVER['HTTP_ORIGIN']) ? rtrim((string)$_SERVER['HTTP_ORIGIN'], '/') : '';
$isHttps = (
    (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ||
    (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https') ||
    (($_SERVER['SERVER_PORT'] ?? '') === '443')
);

// Jangan pernah gunakan Access-Control-Allow-Origin: * untuk endpoint terautentikasi.
if ($allowedOrigin !== '' && $requestOrigin !== '' && hash_equals($allowedOrigin, $requestOrigin)) {
    header('Access-Control-Allow-Origin: ' . $allowedOrigin);
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');
    header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
    header('Vary: Origin');
}

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
if ($method === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// Koneksi PDO MySQL (UTC konsisten dengan format ISO-8601 frontend)
try {
    $dsn = sprintf(
        'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
        (string)($config['db_host'] ?? 'localhost'),
        (int)($config['db_port'] ?? 3306),
        (string)($config['db_name'] ?? '')
    );
    $pdo = new PDO($dsn, (string)($config['db_user'] ?? ''), (string)($config['db_pass'] ?? ''), [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    $pdo->exec("SET time_zone = '+00:00'");
} catch (Throwable $e) {
    error_log('KinerjaKu DB Error: ' . $e->getMessage());
    fail(500, 'Gagal terhubung ke database MySQL. Periksa pengaturan di api/config.php.');
}

// Parsing route dari query string (.htaccess) atau REQUEST_URI
$route = '';
if (isset($_GET['route']) && is_string($_GET['route'])) {
    $route = trim($_GET['route'], '/');
} else {
    $path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
    $pos = strpos($path, '/api/');
    if ($pos !== false) {
        $route = trim(substr($path, $pos + 5), '/');
    } else {
        $route = trim($path, '/');
    }
}
$segments = $route === '' ? [] : explode('/', $route);

// --- Helper Umum ---

function readJsonBody(): array {
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        fail(400, 'Format payload JSON tidak valid.');
    }
    return $decoded;
}

function genId(string $prefix): string {
    return sprintf('%s-%s-%s', $prefix, dechex(time()), bin2hex(random_bytes(5)));
}

function sanitizeClientId(?string $candidate, string $prefix): string {
    if ($candidate !== null && preg_match('/^[a-zA-Z0-9_-]{4,64}$/', $candidate) === 1) {
        return $candidate;
    }
    return genId($prefix);
}

function strOrNull($v, int $maxLen = 2000): ?string {
    if ($v === null) return null;
    $s = trim((string)$v);
    if ($s === '') return null;
    return function_exists('mb_substr') ? mb_substr($s, 0, $maxLen) : substr($s, 0, $maxLen);
}

function cleanStr($v, int $maxLen = 2000, string $default = ''): string {
    if ($v === null) return $default;
    $s = trim((string)$v);
    return function_exists('mb_substr') ? mb_substr($s, 0, $maxLen) : substr($s, 0, $maxLen);
}

function safeUrl(?string $url): ?string {
    if ($url === null || trim($url) === '') return null;
    $trimmed = trim($url);
    $parts = parse_url($trimmed);
    if ($parts === false || empty($parts['scheme'])) return null;
    $scheme = strtolower($parts['scheme']);
    if ($scheme !== 'http' && $scheme !== 'https') return null;
    return function_exists('mb_substr') ? mb_substr($trimmed, 0, 1000) : substr($trimmed, 0, 1000);
}

function toMysqlDateTime(?string $input, bool $fallbackNow = false): ?string {
    if ($input === null || trim($input) === '') {
        return $fallbackNow ? gmdate('Y-m-d H:i:s.000') : null;
    }
    try {
        $dt = new DateTimeImmutable($input);
        $utc = $dt->setTimezone(new DateTimeZone('UTC'));
        return $utc->format('Y-m-d H:i:s.v');
    } catch (Throwable $e) {
        return $fallbackNow ? gmdate('Y-m-d H:i:s.000') : null;
    }
}

function toMysqlDate(?string $input): ?string {
    if ($input === null || trim($input) === '') return null;
    $s = substr(trim($input), 0, 10);
    if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $s) !== 1) return null;
    return $s;
}

function toIso(?string $mysqlDt): ?string {
    if ($mysqlDt === null || $mysqlDt === '') return null;
    $dt = DateTimeImmutable::createFromFormat('Y-m-d H:i:s.u', $mysqlDt, new DateTimeZone('UTC'))
        ?: DateTimeImmutable::createFromFormat('Y-m-d H:i:s', $mysqlDt, new DateTimeZone('UTC'));
    if ($dt === false) {
        try {
            $dt = new DateTimeImmutable($mysqlDt, new DateTimeZone('UTC'));
        } catch (Throwable $e) {
            return $mysqlDt;
        }
    }
    return $dt->format('Y-m-d\TH:i:s.v\Z');
}

function hasDbColumn(PDO $pdo, string $table, string $column): bool {
    static $cache = [];
    $allowed = [
        'profiles' => ['jam_kerja_jumat_mulai', 'jam_kerja_jumat_selesai'],
        'master_skp' => ['target_kuantitas_teks', 'target_waktu_teks'],
    ];
    if (!isset($allowed[$table]) || !in_array($column, $allowed[$table], true)) {
        return false;
    }
    $key = $table . '.' . $column;
    if (!array_key_exists($key, $cache)) {
        try {
            $st = $pdo->query("SHOW COLUMNS FROM `{$table}` LIKE '{$column}'");
            $cache[$key] = (bool)$st->fetch();
        } catch (Throwable $e) {
            $cache[$key] = false;
        }
    }
    return $cache[$key];
}

function profileSelectColumns(PDO $pdo, string $prefix = ''): string {
    $cols = [
        'id', 'nama_lengkap', 'email', 'nip', 'jabatan', 'role', 'is_active',
        'batas_pengingat_timer_jam', 'jam_kerja_mulai', 'jam_kerja_selesai',
    ];
    if (hasDbColumn($pdo, 'profiles', 'jam_kerja_jumat_mulai')) {
        $cols[] = 'jam_kerja_jumat_mulai';
    }
    if (hasDbColumn($pdo, 'profiles', 'jam_kerja_jumat_selesai')) {
        $cols[] = 'jam_kerja_jumat_selesai';
    }
    $cols[] = 'created_at';
    return implode(', ', array_map(function (string $c) use ($prefix): string {
        return $prefix . $c;
    }, $cols));
}

function formatProfile(array $row): array {
    return [
        'id' => (string)$row['id'],
        'nama_lengkap' => (string)$row['nama_lengkap'],
        'email' => (string)$row['email'],
        'nip' => $row['nip'] !== null ? (string)$row['nip'] : null,
        'jabatan' => $row['jabatan'] !== null ? (string)$row['jabatan'] : null,
        'role' => (string)$row['role'],
        'is_active' => ((int)$row['is_active']) === 1,
        'batas_pengingat_timer_jam' => (int)$row['batas_pengingat_timer_jam'],
        'jam_kerja_mulai' => (string)$row['jam_kerja_mulai'],
        'jam_kerja_selesai' => (string)$row['jam_kerja_selesai'],
        'jam_kerja_jumat_mulai' => isset($row['jam_kerja_jumat_mulai']) && $row['jam_kerja_jumat_mulai'] !== ''
            ? (string)$row['jam_kerja_jumat_mulai'] : '07:30',
        'jam_kerja_jumat_selesai' => isset($row['jam_kerja_jumat_selesai']) && $row['jam_kerja_jumat_selesai'] !== ''
            ? (string)$row['jam_kerja_jumat_selesai'] : '16:30',
        'created_at' => toIso($row['created_at']) ?? '',
    ];
}

function formatRhkPimpinan(array $row): array {
    return [
        'id' => (string)$row['id'],
        'user_id' => (string)$row['user_id'],
        'tahun' => (int)$row['tahun'],
        'kode_pimpinan' => (string)$row['kode_pimpinan'],
        'uraian_rhk_pimpinan' => (string)$row['uraian_rhk_pimpinan'],
        'jabatan_pimpinan' => (string)$row['jabatan_pimpinan'],
        'created_at' => toIso($row['created_at']) ?? '',
    ];
}

function formatSkp(array $row): array {
    return [
        'id' => (string)$row['id'],
        'user_id' => (string)$row['user_id'],
        'tahun' => (int)$row['tahun'],
        'rhk_pimpinan_id' => $row['rhk_pimpinan_id'] !== null ? (string)$row['rhk_pimpinan_id'] : null,
        'kode_rhk' => (string)$row['kode_rhk'],
        'nama_rhk' => (string)$row['nama_rhk'],
        'kategori' => (string)$row['kategori'],
        'indikator_kuantitas' => (string)$row['indikator_kuantitas'],
        'target_kuantitas_persen' => (float)$row['target_kuantitas_persen'],
        'target_kuantitas_jumlah' => $row['target_kuantitas_jumlah'] !== null ? (int)$row['target_kuantitas_jumlah'] : null,
        'target_kuantitas_teks' => isset($row['target_kuantitas_teks']) && $row['target_kuantitas_teks'] !== null
            ? (string)$row['target_kuantitas_teks'] : null,
        'satuan' => (string)$row['satuan'],
        'indikator_waktu' => (string)$row['indikator_waktu'],
        'target_hari_kerja' => (int)$row['target_hari_kerja'],
        'target_waktu_teks' => isset($row['target_waktu_teks']) && $row['target_waktu_teks'] !== null
            ? (string)$row['target_waktu_teks'] : null,
        'is_active' => ((int)$row['is_active']) === 1,
        'created_at' => toIso($row['created_at']) ?? '',
    ];
}

function formatRencanaAksi(array $row): array {
    return [
        'id' => (string)$row['id'],
        'user_id' => (string)$row['user_id'],
        'skp_id' => (string)$row['skp_id'],
        'tahun' => (int)$row['tahun'],
        'triwulan' => (int)$row['triwulan'],
        'uraian_rencana_aksi' => (string)$row['uraian_rencana_aksi'],
        'target_aksi' => (string)$row['target_aksi'],
        'realisasi_aksi' => (string)$row['realisasi_aksi'],
        'status' => (string)$row['status'],
        'created_at' => toIso($row['created_at']) ?? '',
    ];
}

function formatSnapshot(array $row): array {
    return [
        'id' => (string)$row['id'],
        'user_id' => (string)$row['user_id'],
        'skp_id' => (string)$row['skp_id'],
        'tipe_periode' => (string)$row['tipe_periode'],
        'label_periode' => (string)$row['label_periode'],
        'capaian_kuantitas_persen' => (float)$row['capaian_kuantitas_persen'],
        'rerata_waktu_hari_kerja' => (float)$row['rerata_waktu_hari_kerja'],
        'created_at' => toIso($row['created_at']) ?? '',
    ];
}

function formatTim(array $row): array {
    return [
        'id' => (string)$row['id'],
        'user_id' => (string)$row['user_id'],
        'nama_tim' => (string)$row['nama_tim'],
        'nomor_sk' => (string)$row['nomor_sk'],
        'peran' => (string)$row['peran'],
        'deskripsi_tugas' => (string)$row['deskripsi_tugas'],
        'periode_mulai' => $row['periode_mulai'] !== null ? (string)$row['periode_mulai'] : null,
        'periode_selesai' => $row['periode_selesai'] !== null ? (string)$row['periode_selesai'] : null,
        'status' => (string)$row['status'],
        'created_at' => toIso($row['created_at']) ?? '',
    ];
}

function formatTugas(array $row): array {
    return [
        'id' => (string)$row['id'],
        'user_id' => (string)$row['user_id'],
        'judul_pekerjaan' => (string)$row['judul_pekerjaan'],
        'deskripsi' => (string)$row['deskripsi'],
        'sumber_tugas' => (string)$row['sumber_tugas'],
        'asal_disposisi' => $row['asal_disposisi'] !== null ? (string)$row['asal_disposisi'] : null,
        'nomor_surat' => $row['nomor_surat'] !== null ? (string)$row['nomor_surat'] : null,
        'tanggal_surat' => $row['tanggal_surat'] !== null ? (string)$row['tanggal_surat'] : null,
        'kategori' => (string)$row['kategori'],
        'skp_id' => $row['skp_id'] !== null ? (string)$row['skp_id'] : null,
        'tim_id' => $row['tim_id'] !== null ? (string)$row['tim_id'] : null,
        'target_hari_kerja_override' => $row['target_hari_kerja_override'] !== null ? (int)$row['target_hari_kerja_override'] : null,
        'tanggal_masuk' => toIso($row['tanggal_masuk']) ?? '',
        'tanggal_mulai_rencana' => $row['tanggal_mulai_rencana'] !== null ? (string)$row['tanggal_mulai_rencana'] : null,
        'fokus_hari_ini' => ((int)$row['fokus_hari_ini']) === 1,
        'urutan_fokus' => (int)$row['urutan_fokus'],
        'status' => (string)$row['status'],
        'progress_persen' => (int)$row['progress_persen'],
        'total_menit_kerja' => (int)$row['total_menit_kerja'],
        'durasi_kerja_internal_hari' => (float)$row['durasi_kerja_internal_hari'],
        'waktu_tunggu_eksternal_hari' => (float)$row['waktu_tunggu_eksternal_hari'],
        'total_lead_time_hari' => (float)$row['total_lead_time_hari'],
        'deadline_est' => $row['deadline_est'] !== null ? (string)$row['deadline_est'] : null,
        'selesai_at' => toIso($row['selesai_at']),
        'created_at' => toIso($row['created_at']) ?? '',
        'updated_at' => toIso($row['updated_at']) ?? '',
    ];
}

function formatSesi(array $row): array {
    return [
        'id' => (string)$row['id'],
        'user_id' => (string)$row['user_id'],
        'tugas_id' => (string)$row['tugas_id'],
        'waktu_mulai' => toIso($row['waktu_mulai']) ?? '',
        'waktu_selesai' => toIso($row['waktu_selesai']),
        'durasi_menit' => $row['durasi_menit'] !== null ? (int)$row['durasi_menit'] : null,
        'catatan_sesi' => $row['catatan_sesi'] !== null ? (string)$row['catatan_sesi'] : null,
        'is_manual_edit' => ((int)$row['is_manual_edit']) === 1,
        'created_at' => toIso($row['created_at']) ?? '',
    ];
}

function formatLog(array $row): array {
    return [
        'id' => (string)$row['id'],
        'user_id' => (string)$row['user_id'],
        'tugas_id' => (string)$row['tugas_id'],
        'status_lama' => $row['status_lama'] !== null ? (string)$row['status_lama'] : null,
        'status_baru' => (string)$row['status_baru'],
        'berubah_at' => toIso($row['berubah_at']) ?? '',
        'catatan' => $row['catatan'] !== null ? (string)$row['catatan'] : null,
    ];
}

function formatBukti(array $row): array {
    return [
        'id' => (string)$row['id'],
        'user_id' => (string)$row['user_id'],
        'tugas_id' => (string)$row['tugas_id'],
        'sesi_id' => $row['sesi_id'] !== null ? (string)$row['sesi_id'] : null,
        'sumber' => (string)$row['sumber'],
        'nama_file_asli' => (string)$row['nama_file_asli'],
        'nama_file_standar' => (string)$row['nama_file_standar'],
        'ukuran_bytes' => (int)$row['ukuran_bytes'],
        'mime_type' => (string)$row['mime_type'],
        'onedrive_item_id' => $row['onedrive_item_id'] !== null ? (string)$row['onedrive_item_id'] : null,
        'onedrive_path' => $row['onedrive_path'] !== null ? (string)$row['onedrive_path'] : null,
        'web_url' => (string)$row['web_url'],
        'uploaded_at' => toIso($row['uploaded_at']) ?? '',
    ];
}

function formatAbsensi(array $row): array {
    return [
        'id' => (string)$row['id'],
        'user_id' => (string)$row['user_id'],
        'jenis_absen' => (string)$row['jenis_absen'],
        'waktu_absen' => toIso($row['waktu_absen']) ?? '',
        'latitude' => $row['latitude'] !== null ? (float)$row['latitude'] : null,
        'longitude' => $row['longitude'] !== null ? (float)$row['longitude'] : null,
        'lokasi_teks' => (string)$row['lokasi_teks'],
        'catatan' => $row['catatan'] !== null ? (string)$row['catatan'] : null,
        'nama_file_standar' => (string)$row['nama_file_standar'],
        'onedrive_item_id' => $row['onedrive_item_id'] !== null ? (string)$row['onedrive_item_id'] : null,
        'onedrive_path' => $row['onedrive_path'] !== null ? (string)$row['onedrive_path'] : null,
        'web_url' => $row['web_url'] !== null ? (string)$row['web_url'] : null,
        'created_at' => toIso($row['created_at']) ?? '',
    ];
}

function formatHariLibur(array $row): array {
    return [
        'id' => (string)$row['id'],
        'tanggal' => (string)$row['tanggal'],
        'keterangan' => (string)$row['keterangan'],
        'created_by' => $row['created_by'] !== null ? (string)$row['created_by'] : null,
        'created_at' => toIso($row['created_at']) ?? '',
    ];
}

// --- Session & Auth Helpers ---

function extractBearerToken(): ?string {
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if ($header === '' && function_exists('getallheaders')) {
        foreach (getallheaders() as $k => $v) {
            if (strtolower((string)$k) === 'authorization') {
                $header = (string)$v;
                break;
            }
        }
    }
    if (preg_match('/^Bearer\s+([a-f0-9]{64})$/i', trim($header), $m) === 1) {
        return strtolower($m[1]);
    }
    return null;
}

function setSessionCookie(string $token, int $days, bool $isHttps, string $allowedOrigin): void {
    $expires = gmdate('D, d M Y H:i:s \G\M\T', time() + $days * 86400);
    $crossOrigin = $allowedOrigin !== '' && $isHttps;
    $sameSite = $crossOrigin ? 'None' : 'Lax';
    $parts = [
        COOKIE_NAME . '=' . $token,
        'Expires=' . $expires,
        'Max-Age=' . ($days * 86400),
        'Path=/',
        'HttpOnly',
        'SameSite=' . $sameSite,
    ];
    if ($isHttps) {
        $parts[] = 'Secure';
    }
    if ($crossOrigin) {
        $parts[] = 'Partitioned';
    }
    header('Set-Cookie: ' . implode('; ', $parts), false);
}

function clearSessionCookie(bool $isHttps, string $allowedOrigin): void {
    $crossOrigin = $allowedOrigin !== '' && $isHttps;
    $sameSite = $crossOrigin ? 'None' : 'Lax';
    $parts = [
        COOKIE_NAME . '=',
        'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
        'Max-Age=0',
        'Path=/',
        'HttpOnly',
        'SameSite=' . $sameSite,
    ];
    if ($isHttps) {
        $parts[] = 'Secure';
    }
    if ($crossOrigin) {
        $parts[] = 'Partitioned';
    }
    header('Set-Cookie: ' . implode('; ', $parts), false);
}

function verifyCsrfForCookieMutation(string $method, string $allowedOrigin, string $requestOrigin): void {
    if (!in_array($method, ['POST', 'PUT', 'PATCH', 'DELETE'], true)) {
        return;
    }
    $xrw = $_SERVER['HTTP_X_REQUESTED_WITH'] ?? '';
    if (hash_equals(CSRF_HEADER_VALUE, $xrw)) {
        return;
    }
    if ($requestOrigin !== '') {
        $host = $_SERVER['HTTP_X_FORWARDED_HOST'] ?? $_SERVER['HTTP_HOST'] ?? '';
        $originHost = (string)(parse_url($requestOrigin, PHP_URL_HOST) ?? '');
        $originPort = parse_url($requestOrigin, PHP_URL_PORT);
        $originHostPort = $originPort ? ($originHost . ':' . $originPort) : $originHost;
        if (
            ($allowedOrigin !== '' && hash_equals($allowedOrigin, $requestOrigin)) ||
            ($host !== '' && (strcasecmp($originHostPort, $host) === 0 || strcasecmp($originHost, $host) === 0))
        ) {
            return;
        }
    }
    fail(403, 'Permintaan ditolak (verifikasi keamanan asal permintaan gagal).');
}

function createSession(PDO $pdo, string $userId, int $days, bool $isHttps, string $allowedOrigin): string {
    $pdo->exec('DELETE FROM user_sessions WHERE expires_at < UTC_TIMESTAMP(3)');
    $token = bin2hex(random_bytes(32));
    $hash = hash('sha256', $token);
    $expiresAt = gmdate('Y-m-d H:i:s.000', time() + $days * 86400);
    $stmt = $pdo->prepare(
        'INSERT INTO user_sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)'
    );
    $stmt->execute([genId('ses'), $userId, $hash, $expiresAt]);
    setSessionCookie($token, $days, $isHttps, $allowedOrigin);
    return $token;
}

/** @return array{user: array, token_hash: string, from_cookie: bool} */
function requireAuth(PDO $pdo, string $method, string $allowedOrigin, string $requestOrigin): array {
    $bearer = extractBearerToken();
    $fromCookie = false;
    $token = $bearer;
    if ($token === null && isset($_COOKIE[COOKIE_NAME]) && is_string($_COOKIE[COOKIE_NAME])) {
        $candidate = trim($_COOKIE[COOKIE_NAME]);
        if (preg_match('/^[a-f0-9]{64}$/i', $candidate) === 1) {
            $token = strtolower($candidate);
            $fromCookie = true;
        }
    }
    if ($token === null) {
        fail(401, 'Silakan masuk terlebih dahulu.');
    }
    if ($fromCookie) {
        verifyCsrfForCookieMutation($method, $allowedOrigin, $requestOrigin);
    }
    $hash = hash('sha256', $token);
    $pCols = profileSelectColumns($pdo, 'p.');
    $stmt = $pdo->prepare(
        "SELECT {$pCols}
         FROM user_sessions s
         INNER JOIN profiles p ON p.id = s.user_id
         WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP(3)
         LIMIT 1"
    );
    $stmt->execute([$hash]);
    $row = $stmt->fetch();
    if (!$row) {
        fail(401, 'Sesi Anda telah berakhir. Silakan masuk kembali.');
    }
    if (((int)$row['is_active']) !== 1) {
        fail(403, 'Akun Anda sedang dinonaktifkan oleh Admin.');
    }
    return ['user' => formatProfile($row), 'token_hash' => $hash, 'from_cookie' => $fromCookie];
}

function requireAdmin(array $user): void {
    if ($user['role'] !== 'admin') {
        fail(403, 'Akses ditolak. Fitur ini khusus Admin.');
    }
}

function assertOwned(PDO $pdo, string $table, string $id, string $userId): void {
    $allowed = ['master_rhk_pimpinan', 'master_skp', 'master_tim', 'tugas_aktif', 'sesi_kerja'];
    if (!in_array($table, $allowed, true)) {
        fail(500, 'Referensi tabel tidak valid.');
    }
    $stmt = $pdo->prepare("SELECT id FROM {$table} WHERE id = ? AND user_id = ? LIMIT 1");
    $stmt->execute([$id, $userId]);
    if (!$stmt->fetch()) {
        fail(403, 'Referensi data tidak ditemukan atau bukan milik akun Anda.');
    }
}

function fetchBootstrap(PDO $pdo, array $me): array {
    $uid = $me['id'];

    // Privasi ketat: Admin hanya mendapat daftar kolom dasar profiles (tanpa password_hash
    // dan tanpa akses ke data kinerja user lain).
    if ($me['role'] === 'admin') {
        $pCols = profileSelectColumns($pdo);
        $profilesRows = $pdo->query(
            "SELECT {$pCols} FROM profiles ORDER BY created_at ASC"
        )->fetchAll();
        $profiles = array_map('formatProfile', $profilesRows);
    } else {
        $profiles = [$me];
    }

    $q = function (string $sql) use ($pdo, $uid): array {
        $st = $pdo->prepare($sql);
        $st->execute([$uid]);
        return $st->fetchAll();
    };

    return [
        'profiles' => $profiles,
        'master_rhk_pimpinan' => array_map('formatRhkPimpinan', $q(
            'SELECT * FROM master_rhk_pimpinan WHERE user_id = ? ORDER BY tahun DESC, kode_pimpinan ASC'
        )),
        'master_skp' => array_map('formatSkp', $q(
            'SELECT * FROM master_skp WHERE user_id = ? ORDER BY tahun DESC, kode_rhk ASC'
        )),
        'rencana_aksi_triwulan' => array_map('formatRencanaAksi', $q(
            'SELECT * FROM rencana_aksi_triwulan WHERE user_id = ? ORDER BY tahun DESC, triwulan ASC'
        )),
        'rhk_historis_snapshot' => array_map('formatSnapshot', $q(
            'SELECT * FROM rhk_historis_snapshot WHERE user_id = ? ORDER BY created_at DESC'
        )),
        'master_tim' => array_map('formatTim', $q(
            'SELECT * FROM master_tim WHERE user_id = ? ORDER BY created_at DESC'
        )),
        'tugas_aktif' => array_map('formatTugas', $q(
            'SELECT * FROM tugas_aktif WHERE user_id = ? ORDER BY updated_at DESC'
        )),
        'sesi_kerja' => array_map('formatSesi', $q(
            'SELECT * FROM sesi_kerja WHERE user_id = ? ORDER BY waktu_mulai DESC'
        )),
        'log_status' => array_map('formatLog', $q(
            'SELECT * FROM log_status WHERE user_id = ? ORDER BY berubah_at ASC'
        )),
        'bukti_dukung' => array_map('formatBukti', $q(
            'SELECT * FROM bukti_dukung WHERE user_id = ? ORDER BY uploaded_at DESC'
        )),
        'riwayat_absensi' => array_map('formatAbsensi', $q(
            'SELECT * FROM riwayat_absensi WHERE user_id = ? ORDER BY waktu_absen DESC'
        )),
        'hari_libur' => array_map('formatHariLibur', $pdo->query(
            'SELECT * FROM hari_libur ORDER BY tanggal ASC'
        )->fetchAll()),
    ];
}

// --- Routing ---

$s0 = $segments[0] ?? '';
$s1 = $segments[1] ?? '';
$s2 = $segments[2] ?? '';
$sessionDays = max(1, (int)($config['session_days'] ?? 14));

// 1. Health check
if ($s0 === 'health' && $method === 'GET') {
    jsonResponse(200, ['ok' => true, 'db' => 'mysql']);
}

// 2. Auth Routes
if ($s0 === 'auth') {
    if ($s1 === 'register' && $method === 'POST') {
        $body = readJsonBody();
        $nama = cleanStr($body['nama_lengkap'] ?? '', 180);
        $email = strtolower(cleanStr($body['email'] ?? '', 190));
        $password = (string)($body['password'] ?? '');
        $nip = strOrNull($body['nip'] ?? null, 40);
        $jabatan = strOrNull($body['jabatan'] ?? null, 180);

        $namaLen = function_exists('mb_strlen') ? mb_strlen($nama) : strlen($nama);
        if ($nama === '' || $namaLen < 2) {
            fail(400, 'Nama lengkap minimal 2 karakter.');
        }
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            fail(400, 'Format email tidak valid.');
        }
        if (strlen($password) < 8) {
            fail(400, 'Kata sandi minimal 8 karakter.');
        }

        $pdo->beginTransaction();
        try {
            $dup = $pdo->prepare('SELECT id FROM profiles WHERE email = ? LIMIT 1');
            $dup->execute([$email]);
            if ($dup->fetch()) {
                $pdo->rollBack();
                fail(409, 'Email sudah terdaftar.');
            }
            $cnt = (int)$pdo->query('SELECT COUNT(*) FROM profiles FOR UPDATE')->fetchColumn();
            $role = $cnt === 0 ? 'admin' : 'user';
            $uid = genId('usr');
            $hash = password_hash($password, PASSWORD_DEFAULT);

            $ins = $pdo->prepare(
                'INSERT INTO profiles (id, nama_lengkap, email, password_hash, nip, jabatan, role, is_active)
                 VALUES (?, ?, ?, ?, ?, ?, ?, 1)'
            );
            $ins->execute([$uid, $nama, $email, $hash, $nip, $jabatan, $role]);
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            fail(500, 'Gagal mendaftarkan akun. Coba beberapa saat lagi.');
        }

        $pCols = profileSelectColumns($pdo);
        $st = $pdo->prepare("SELECT {$pCols} FROM profiles WHERE id = ? LIMIT 1");
        $st->execute([$uid]);
        $user = formatProfile($st->fetch());
        $token = createSession($pdo, $uid, $sessionDays, $isHttps, $allowedOrigin);
        jsonResponse(201, ['ok' => true, 'token' => $token, 'user' => $user, 'data' => fetchBootstrap($pdo, $user)]);
    }

    if ($s1 === 'login' && $method === 'POST') {
        $body = readJsonBody();
        $email = strtolower(cleanStr($body['email'] ?? '', 190));
        $password = (string)($body['password'] ?? '');
        if ($email === '' || $password === '') {
            fail(400, 'Email dan kata sandi wajib diisi.');
        }

        $st = $pdo->prepare('SELECT * FROM profiles WHERE email = ? LIMIT 1');
        $st->execute([$email]);
        $row = $st->fetch();
        if (!$row || !password_verify($password, (string)$row['password_hash'])) {
            fail(401, 'Email atau kata sandi tidak sesuai.');
        }
        if (((int)$row['is_active']) !== 1) {
            fail(403, 'Akun Anda sedang dinonaktifkan oleh Admin.');
        }
        $user = formatProfile($row);
        $token = createSession($pdo, $user['id'], $sessionDays, $isHttps, $allowedOrigin);
        jsonResponse(200, ['ok' => true, 'token' => $token, 'user' => $user, 'data' => fetchBootstrap($pdo, $user)]);
    }

    if ($s1 === 'logout' && $method === 'POST') {
        $bearer = extractBearerToken();
        $token = $bearer ?: (isset($_COOKIE[COOKIE_NAME]) ? (string)$_COOKIE[COOKIE_NAME] : null);
        if ($token && preg_match('/^[a-f0-9]{64}$/i', $token) === 1) {
            $stmt = $pdo->prepare('DELETE FROM user_sessions WHERE token_hash = ?');
            $stmt->execute([hash('sha256', strtolower($token))]);
        }
        clearSessionCookie($isHttps, $allowedOrigin);
        jsonResponse(200, ['ok' => true]);
    }

    if ($s1 === 'me' && $method === 'GET') {
        $auth = requireAuth($pdo, $method, $allowedOrigin, $requestOrigin);
        jsonResponse(200, ['ok' => true, 'user' => $auth['user']]);
    }

    fail(404, 'Endpoint autentikasi tidak ditemukan.');
}

// Semua endpoint berikut WAJIB login
$auth = requireAuth($pdo, $method, $allowedOrigin, $requestOrigin);
$me = $auth['user'];
$uid = $me['id'];

// 3. Bootstrap
if ($s0 === 'bootstrap' && $method === 'GET') {
    jsonResponse(200, ['ok' => true, 'user' => $me, 'data' => fetchBootstrap($pdo, $me)]);
}

// 4. Profile (milik sendiri)
if ($s0 === 'profile' && ($method === 'PATCH' || $method === 'PUT')) {
    $body = readJsonBody();
    $nama = cleanStr($body['nama_lengkap'] ?? $me['nama_lengkap'], 180);
    if ($nama === '') fail(400, 'Nama lengkap tidak boleh kosong.');
    $nip = array_key_exists('nip', $body) ? strOrNull($body['nip'], 40) : $me['nip'];
    $jabatan = array_key_exists('jabatan', $body) ? strOrNull($body['jabatan'], 180) : $me['jabatan'];
    $batas = max(1, min(24, (int)($body['batas_pengingat_timer_jam'] ?? $me['batas_pengingat_timer_jam'])));
    $mulai = preg_match('/^\d{2}:\d{2}$/', (string)($body['jam_kerja_mulai'] ?? '')) === 1
        ? (string)$body['jam_kerja_mulai'] : $me['jam_kerja_mulai'];
    $selesai = preg_match('/^\d{2}:\d{2}$/', (string)($body['jam_kerja_selesai'] ?? '')) === 1
        ? (string)$body['jam_kerja_selesai'] : $me['jam_kerja_selesai'];

    $sets = [
        'nama_lengkap = ?', 'nip = ?', 'jabatan = ?', 'batas_pengingat_timer_jam = ?',
        'jam_kerja_mulai = ?', 'jam_kerja_selesai = ?',
    ];
    $params = [$nama, $nip, $jabatan, $batas, $mulai, $selesai];

    if (hasDbColumn($pdo, 'profiles', 'jam_kerja_jumat_mulai')) {
        $jMulai = preg_match('/^\d{2}:\d{2}$/', (string)($body['jam_kerja_jumat_mulai'] ?? '')) === 1
            ? (string)$body['jam_kerja_jumat_mulai'] : ($me['jam_kerja_jumat_mulai'] ?? '07:30');
        $sets[] = 'jam_kerja_jumat_mulai = ?';
        $params[] = $jMulai;
    }
    if (hasDbColumn($pdo, 'profiles', 'jam_kerja_jumat_selesai')) {
        $jSelesai = preg_match('/^\d{2}:\d{2}$/', (string)($body['jam_kerja_jumat_selesai'] ?? '')) === 1
            ? (string)$body['jam_kerja_jumat_selesai'] : ($me['jam_kerja_jumat_selesai'] ?? '16:30');
        $sets[] = 'jam_kerja_jumat_selesai = ?';
        $params[] = $jSelesai;
    }
    $params[] = $uid;

    $st = $pdo->prepare('UPDATE profiles SET ' . implode(', ', $sets) . ' WHERE id = ?');
    $st->execute($params);
    $pCols = profileSelectColumns($pdo);
    $get = $pdo->prepare("SELECT {$pCols} FROM profiles WHERE id = ? LIMIT 1");
    $get->execute([$uid]);
    jsonResponse(200, ['ok' => true, 'item' => formatProfile($get->fetch())]);
}

// 5. Admin: Manajemen Akun Pengguna (tanpa akses ke tabel kinerja user lain)
if ($s0 === 'admin' && $s1 === 'users') {
    requireAdmin($me);
    $pCols = profileSelectColumns($pdo);

    if ($s2 === '' && $method === 'POST') {
        $body = readJsonBody();
        $nama = cleanStr($body['nama_lengkap'] ?? '', 180);
        $email = strtolower(cleanStr($body['email'] ?? '', 190));
        $password = (string)($body['password'] ?? '');
        $nip = strOrNull($body['nip'] ?? null, 40);
        $jabatan = strOrNull($body['jabatan'] ?? null, 180);
        $role = isset($body['role']) && in_array($body['role'], ['admin', 'user'], true)
            ? (string)$body['role'] : 'user';
        $isActive = array_key_exists('is_active', $body) ? ($body['is_active'] ? 1 : 0) : 1;

        if ($nama === '' || (function_exists('mb_strlen') ? mb_strlen($nama) : strlen($nama)) < 2) {
            fail(400, 'Nama lengkap minimal 2 karakter.');
        }
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            fail(400, 'Format email tidak valid.');
        }
        if (strlen($password) < 8) {
            fail(400, 'Kata sandi minimal 8 karakter.');
        }
        $dup = $pdo->prepare('SELECT id FROM profiles WHERE email = ? LIMIT 1');
        $dup->execute([$email]);
        if ($dup->fetch()) {
            fail(409, 'Email sudah terdaftar.');
        }

        $newId = genId('usr');
        $hash = password_hash($password, PASSWORD_DEFAULT);
        $pdo->prepare(
            'INSERT INTO profiles (id, nama_lengkap, email, password_hash, nip, jabatan, role, is_active)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        )->execute([$newId, $nama, $email, $hash, $nip, $jabatan, $role, $isActive]);

        $get = $pdo->prepare("SELECT {$pCols} FROM profiles WHERE id = ? LIMIT 1");
        $get->execute([$newId]);
        jsonResponse(201, ['ok' => true, 'item' => formatProfile($get->fetch())]);
    }

    if ($s2 !== '' && ($method === 'PATCH' || $method === 'PUT')) {
        $targetId = $s2;
        $body = readJsonBody();

        $get = $pdo->prepare('SELECT * FROM profiles WHERE id = ? LIMIT 1');
        $get->execute([$targetId]);
        $target = $get->fetch();
        if (!$target) fail(404, 'Akun pengguna tidak ditemukan.');

        $newNama = array_key_exists('nama_lengkap', $body) ? cleanStr($body['nama_lengkap'], 180) : (string)$target['nama_lengkap'];
        if ($newNama === '') fail(400, 'Nama lengkap tidak boleh kosong.');

        $newEmail = array_key_exists('email', $body) ? strtolower(cleanStr($body['email'], 190)) : (string)$target['email'];
        if (!filter_var($newEmail, FILTER_VALIDATE_EMAIL)) fail(400, 'Format email tidak valid.');
        if ($newEmail !== (string)$target['email']) {
            $dup = $pdo->prepare('SELECT id FROM profiles WHERE email = ? AND id <> ? LIMIT 1');
            $dup->execute([$newEmail, $targetId]);
            if ($dup->fetch()) fail(409, 'Email sudah dipakai akun lain.');
        }

        $newNip = array_key_exists('nip', $body) ? strOrNull($body['nip'], 40) : $target['nip'];
        $newJabatan = array_key_exists('jabatan', $body) ? strOrNull($body['jabatan'], 180) : $target['jabatan'];
        $newActive = array_key_exists('is_active', $body) ? ($body['is_active'] ? 1 : 0) : (int)$target['is_active'];
        $newRole = isset($body['role']) && in_array($body['role'], ['admin', 'user'], true)
            ? (string)$body['role'] : (string)$target['role'];

        if ($targetId === $uid && ($newActive === 0 || $newRole !== 'admin')) {
            fail(400, 'Anda tidak dapat menonaktifkan atau mencabut peran Admin dari akun sendiri.');
        }

        $sets = ['nama_lengkap = ?', 'email = ?', 'nip = ?', 'jabatan = ?', 'is_active = ?', 'role = ?'];
        $params = [$newNama, $newEmail, $newNip, $newJabatan, $newActive, $newRole];

        $newPass = (string)($body['password'] ?? '');
        if ($newPass !== '') {
            if (strlen($newPass) < 8) fail(400, 'Kata sandi baru minimal 8 karakter.');
            $sets[] = 'password_hash = ?';
            $params[] = password_hash($newPass, PASSWORD_DEFAULT);
        }
        $params[] = $targetId;

        $pdo->prepare('UPDATE profiles SET ' . implode(', ', $sets) . ' WHERE id = ?')->execute($params);
        if ($newActive === 0) {
            $pdo->prepare('DELETE FROM user_sessions WHERE user_id = ?')->execute([$targetId]);
        }

        $sel = $pdo->prepare("SELECT {$pCols} FROM profiles WHERE id = ? LIMIT 1");
        $sel->execute([$targetId]);
        jsonResponse(200, ['ok' => true, 'item' => formatProfile($sel->fetch())]);
    }

    if ($s2 !== '' && $method === 'DELETE') {
        $targetId = $s2;
        if ($targetId === $uid) {
            fail(400, 'Anda tidak dapat menghapus akun Anda sendiri.');
        }
        $chk = $pdo->prepare('SELECT id FROM profiles WHERE id = ? LIMIT 1');
        $chk->execute([$targetId]);
        if (!$chk->fetch()) fail(404, 'Akun pengguna tidak ditemukan.');

        $pdo->prepare('DELETE FROM profiles WHERE id = ?')->execute([$targetId]);
        jsonResponse(200, ['ok' => true]);
    }
}

// 6. Hari Libur Nasional (Global — dikelola Admin)
if ($s0 === 'hari-libur') {
    if ($s1 === 'import' && $method === 'POST') {
        requireAdmin($me);
        $body = readJsonBody();
        $rows = $body['rows'] ?? [];
        if (!is_array($rows)) fail(400, 'Daftar hari libur tidak valid.');
        $ins = $pdo->prepare(
            'INSERT INTO hari_libur (id, tanggal, keterangan, created_by)
             VALUES (?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE keterangan = VALUES(keterangan)'
        );
        $imported = 0;
        foreach ($rows as $r) {
            if (!is_array($r)) continue;
            $tgl = toMysqlDate($r['tanggal'] ?? null);
            $ket = cleanStr($r['keterangan'] ?? '', 255);
            if ($tgl && $ket !== '') {
                $ins->execute(['lib-' . str_replace('-', '', $tgl), $tgl, $ket, $uid]);
                $imported++;
            }
        }
        $all = array_map('formatHariLibur', $pdo->query('SELECT * FROM hari_libur ORDER BY tanggal ASC')->fetchAll());
        jsonResponse(200, ['ok' => true, 'imported' => $imported, 'items' => $all]);
    }

    if ($method === 'POST' && $s1 === '') {
        requireAdmin($me);
        $body = readJsonBody();
        $tgl = toMysqlDate($body['tanggal'] ?? null);
        $ket = cleanStr($body['keterangan'] ?? '', 255);
        if (!$tgl || $ket === '') fail(400, 'Tanggal dan keterangan wajib diisi.');
        $id = sanitizeClientId($body['id'] ?? null, 'lib');
        $st = $pdo->prepare(
            'INSERT INTO hari_libur (id, tanggal, keterangan, created_by)
             VALUES (?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE keterangan = VALUES(keterangan)'
        );
        $st->execute([$id, $tgl, $ket, $uid]);
        $get = $pdo->prepare('SELECT * FROM hari_libur WHERE tanggal = ? LIMIT 1');
        $get->execute([$tgl]);
        jsonResponse(201, ['ok' => true, 'item' => formatHariLibur($get->fetch())]);
    }

    if (($method === 'PUT' || $method === 'PATCH') && $s1 !== '') {
        requireAdmin($me);
        $body = readJsonBody();
        $tgl = toMysqlDate($body['tanggal'] ?? null);
        $ket = cleanStr($body['keterangan'] ?? '', 255);
        if (!$tgl || $ket === '') fail(400, 'Tanggal dan keterangan wajib diisi.');
        $st = $pdo->prepare('UPDATE hari_libur SET tanggal = ?, keterangan = ? WHERE id = ?');
        $st->execute([$tgl, $ket, $s1]);
        $get = $pdo->prepare('SELECT * FROM hari_libur WHERE id = ? LIMIT 1');
        $get->execute([$s1]);
        $row = $get->fetch();
        if (!$row) fail(404, 'Hari libur tidak ditemukan.');
        jsonResponse(200, ['ok' => true, 'item' => formatHariLibur($row)]);
    }

    if ($method === 'DELETE' && $s1 !== '') {
        requireAdmin($me);
        $pdo->prepare('DELETE FROM hari_libur WHERE id = ?')->execute([$s1]);
        jsonResponse(200, ['ok' => true]);
    }
}

// 7. Master RHK Pimpinan (Pertahun, Privat per user)
if ($s0 === 'master-rhk-pimpinan') {
    if ($method === 'POST' && $s1 === '') {
        $b = readJsonBody();
        $id = sanitizeClientId($b['id'] ?? null, 'rhkp');
        $chk = $pdo->prepare('SELECT user_id FROM master_rhk_pimpinan WHERE id = ?');
        $chk->execute([$id]);
        if ($row = $chk->fetch()) {
            if ($row['user_id'] !== $uid) fail(403, 'Akses ditolak.');
            $id = genId('rhkp');
        }
        $tahun = max(2020, min(2100, (int)($b['tahun'] ?? gmdate('Y'))));
        $kode = cleanStr($b['kode_pimpinan'] ?? '', 32);
        $uraian = cleanStr($b['uraian_rhk_pimpinan'] ?? '', 2000);
        $jabatan = cleanStr($b['jabatan_pimpinan'] ?? '', 180);
        if ($kode === '' || $uraian === '') fail(400, 'Kode dan uraian RHK pimpinan wajib diisi.');
        $pdo->prepare(
            'INSERT INTO master_rhk_pimpinan (id, user_id, tahun, kode_pimpinan, uraian_rhk_pimpinan, jabatan_pimpinan)
             VALUES (?, ?, ?, ?, ?, ?)'
        )->execute([$id, $uid, $tahun, $kode, $uraian, $jabatan]);
        $g = $pdo->prepare('SELECT * FROM master_rhk_pimpinan WHERE id = ? AND user_id = ?');
        $g->execute([$id, $uid]);
        jsonResponse(201, ['ok' => true, 'item' => formatRhkPimpinan($g->fetch())]);
    }

    if (($method === 'PUT' || $method === 'PATCH') && $s1 !== '') {
        $b = readJsonBody();
        $tahun = max(2020, min(2100, (int)($b['tahun'] ?? gmdate('Y'))));
        $kode = cleanStr($b['kode_pimpinan'] ?? '', 32);
        $uraian = cleanStr($b['uraian_rhk_pimpinan'] ?? '', 2000);
        $jabatan = cleanStr($b['jabatan_pimpinan'] ?? '', 180);
        if ($kode === '' || $uraian === '') fail(400, 'Kode dan uraian RHK pimpinan wajib diisi.');
        $pdo->prepare(
            'UPDATE master_rhk_pimpinan SET tahun = ?, kode_pimpinan = ?, uraian_rhk_pimpinan = ?, jabatan_pimpinan = ?
             WHERE id = ? AND user_id = ?'
        )->execute([$tahun, $kode, $uraian, $jabatan, $s1, $uid]);
        $g = $pdo->prepare('SELECT * FROM master_rhk_pimpinan WHERE id = ? AND user_id = ?');
        $g->execute([$s1, $uid]);
        $row = $g->fetch();
        if (!$row) fail(404, 'RHK pimpinan tidak ditemukan.');
        jsonResponse(200, ['ok' => true, 'item' => formatRhkPimpinan($row)]);
    }

    if ($method === 'DELETE' && $s1 !== '') {
        $pdo->prepare('DELETE FROM master_rhk_pimpinan WHERE id = ? AND user_id = ?')->execute([$s1, $uid]);
        jsonResponse(200, ['ok' => true]);
    }
}

// 8. Master SKP / RHK Pribadi (Pertahun + Salin RHK Antar Tahun)
if ($s0 === 'master-skp') {
    if ($s1 === 'copy-year' && $method === 'POST') {
        $b = readJsonBody();
        $sourceTahun = max(2020, min(2100, (int)($b['source_tahun'] ?? 0)));
        $targetTahun = max(2020, min(2100, (int)($b['target_tahun'] ?? 0)));
        if ($sourceTahun === $targetTahun) {
            fail(400, 'Tahun sumber dan tahun tujuan harus berbeda.');
        }

        $pdo->beginTransaction();
        try {
            // Salin RHK Pimpinan
            $srcPimp = $pdo->prepare('SELECT * FROM master_rhk_pimpinan WHERE user_id = ? AND tahun = ?');
            $srcPimp->execute([$uid, $sourceTahun]);
            $existingPimp = $pdo->prepare('SELECT id, kode_pimpinan FROM master_rhk_pimpinan WHERE user_id = ? AND tahun = ?');
            $existingPimp->execute([$uid, $targetTahun]);
            $pimpByKode = [];
            foreach ($existingPimp->fetchAll() as $ep) {
                $pimpByKode[strtoupper($ep['kode_pimpinan'])] = $ep['id'];
            }
            $pimpIdMap = [];
            $copiedPimp = 0;
            $insPimp = $pdo->prepare(
                'INSERT INTO master_rhk_pimpinan (id, user_id, tahun, kode_pimpinan, uraian_rhk_pimpinan, jabatan_pimpinan)
                 VALUES (?, ?, ?, ?, ?, ?)'
            );
            foreach ($srcPimp->fetchAll() as $sp) {
                $k = strtoupper($sp['kode_pimpinan']);
                if (isset($pimpByKode[$k])) {
                    $pimpIdMap[$sp['id']] = $pimpByKode[$k];
                } else {
                    $newId = genId('rhkp');
                    $insPimp->execute([$newId, $uid, $targetTahun, $sp['kode_pimpinan'], $sp['uraian_rhk_pimpinan'], $sp['jabatan_pimpinan']]);
                    $pimpIdMap[$sp['id']] = $newId;
                    $pimpByKode[$k] = $newId;
                    $copiedPimp++;
                }
            }

            // Salin RHK Pribadi (SKP)
            $srcSkp = $pdo->prepare('SELECT * FROM master_skp WHERE user_id = ? AND tahun = ?');
            $srcSkp->execute([$uid, $sourceTahun]);
            $existingSkp = $pdo->prepare('SELECT kode_rhk FROM master_skp WHERE user_id = ? AND tahun = ?');
            $existingSkp->execute([$uid, $targetTahun]);
            $existingKodeSet = [];
            foreach ($existingSkp->fetchAll() as $es) {
                $existingKodeSet[strtoupper($es['kode_rhk'])] = true;
            }
            $copiedSkp = 0;
            $insSkp = $pdo->prepare(
                'INSERT INTO master_skp (id, user_id, tahun, rhk_pimpinan_id, kode_rhk, nama_rhk, kategori,
                    indikator_kuantitas, target_kuantitas_persen, target_kuantitas_jumlah, satuan,
                    indikator_waktu, target_hari_kerja, is_active)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)'
            );
            foreach ($srcSkp->fetchAll() as $ss) {
                $k = strtoupper($ss['kode_rhk']);
                if (isset($existingKodeSet[$k])) continue;
                $mappedPimp = ($ss['rhk_pimpinan_id'] && isset($pimpIdMap[$ss['rhk_pimpinan_id']]))
                    ? $pimpIdMap[$ss['rhk_pimpinan_id']] : null;
                $insSkp->execute([
                    genId('skp'), $uid, $targetTahun, $mappedPimp, $ss['kode_rhk'], $ss['nama_rhk'],
                    $ss['kategori'], $ss['indikator_kuantitas'], $ss['target_kuantitas_persen'],
                    $ss['target_kuantitas_jumlah'], $ss['satuan'], $ss['indikator_waktu'],
                    $ss['target_hari_kerja'],
                ]);
                $existingKodeSet[$k] = true;
                $copiedSkp++;
            }
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            fail(500, 'Gagal menyalin RHK ke tahun tujuan.');
        }

        jsonResponse(200, [
            'ok' => true,
            'copied_pimpinan' => $copiedPimp,
            'copied_skp' => $copiedSkp,
            'data' => fetchBootstrap($pdo, $me),
        ]);
    }

    if ($method === 'POST' && $s1 === '') {
        $b = readJsonBody();
        $id = sanitizeClientId($b['id'] ?? null, 'skp');
        $chk = $pdo->prepare('SELECT user_id FROM master_skp WHERE id = ?');
        $chk->execute([$id]);
        if ($row = $chk->fetch()) {
            if ($row['user_id'] !== $uid) fail(403, 'Akses ditolak.');
            $id = genId('skp');
        }
        $pimpId = strOrNull($b['rhk_pimpinan_id'] ?? null, 64);
        if ($pimpId !== null) assertOwned($pdo, 'master_rhk_pimpinan', $pimpId, $uid);
        $tahun = max(2020, min(2100, (int)($b['tahun'] ?? gmdate('Y'))));
        $kode = cleanStr($b['kode_rhk'] ?? '', 32);
        $nama = cleanStr($b['nama_rhk'] ?? '', 2000);
        if ($kode === '' || $nama === '') fail(400, 'Kode dan nama RHK wajib diisi.');
        $kat = in_array($b['kategori'] ?? '', ['SKP Utama', 'Tambahan'], true) ? (string)$b['kategori'] : 'SKP Utama';
        $hasKTeks = hasDbColumn($pdo, 'master_skp', 'target_kuantitas_teks');
        $hasWTeks = hasDbColumn($pdo, 'master_skp', 'target_waktu_teks');
        $cols = ['id', 'user_id', 'tahun', 'rhk_pimpinan_id', 'kode_rhk', 'nama_rhk', 'kategori',
            'indikator_kuantitas', 'target_kuantitas_persen', 'target_kuantitas_jumlah',
            'satuan', 'indikator_waktu', 'target_hari_kerja', 'is_active'];
        $vals = [
            $id, $uid, $tahun, $pimpId, $kode, $nama, $kat,
            cleanStr($b['indikator_kuantitas'] ?? '', 1000),
            max(0, min(1000, (float)($b['target_kuantitas_persen'] ?? 100))),
            isset($b['target_kuantitas_jumlah']) && $b['target_kuantitas_jumlah'] !== null && $b['target_kuantitas_jumlah'] !== ''
                ? max(0, (int)$b['target_kuantitas_jumlah']) : null,
            cleanStr($b['satuan'] ?? 'Dokumen', 64, 'Dokumen'),
            cleanStr($b['indikator_waktu'] ?? '', 1000),
            max(1, min(365, (int)($b['target_hari_kerja'] ?? 3))),
            isset($b['is_active']) ? ($b['is_active'] ? 1 : 0) : 1,
        ];
        if ($hasKTeks) {
            $cols[] = 'target_kuantitas_teks';
            $vals[] = strOrNull($b['target_kuantitas_teks'] ?? null, 120);
        }
        if ($hasWTeks) {
            $cols[] = 'target_waktu_teks';
            $vals[] = strOrNull($b['target_waktu_teks'] ?? null, 120);
        }
        $placeholders = implode(', ', array_fill(0, count($cols), '?'));
        $pdo->prepare('INSERT INTO master_skp (' . implode(', ', $cols) . ") VALUES ({$placeholders})")->execute($vals);
        $g = $pdo->prepare('SELECT * FROM master_skp WHERE id = ? AND user_id = ?');
        $g->execute([$id, $uid]);
        jsonResponse(201, ['ok' => true, 'item' => formatSkp($g->fetch())]);
    }

    if (($method === 'PUT' || $method === 'PATCH') && $s1 !== '') {
        $b = readJsonBody();
        $pimpId = strOrNull($b['rhk_pimpinan_id'] ?? null, 64);
        if ($pimpId !== null) assertOwned($pdo, 'master_rhk_pimpinan', $pimpId, $uid);
        $tahun = max(2020, min(2100, (int)($b['tahun'] ?? gmdate('Y'))));
        $kode = cleanStr($b['kode_rhk'] ?? '', 32);
        $nama = cleanStr($b['nama_rhk'] ?? '', 2000);
        if ($kode === '' || $nama === '') fail(400, 'Kode dan nama RHK wajib diisi.');
        $kat = in_array($b['kategori'] ?? '', ['SKP Utama', 'Tambahan'], true) ? (string)$b['kategori'] : 'SKP Utama';
        $sets = [
            'tahun = ?', 'rhk_pimpinan_id = ?', 'kode_rhk = ?', 'nama_rhk = ?', 'kategori = ?',
            'indikator_kuantitas = ?', 'target_kuantitas_persen = ?', 'target_kuantitas_jumlah = ?',
            'satuan = ?', 'indikator_waktu = ?', 'target_hari_kerja = ?', 'is_active = ?',
        ];
        $vals = [
            $tahun, $pimpId, $kode, $nama, $kat,
            cleanStr($b['indikator_kuantitas'] ?? '', 1000),
            max(0, min(1000, (float)($b['target_kuantitas_persen'] ?? 100))),
            isset($b['target_kuantitas_jumlah']) && $b['target_kuantitas_jumlah'] !== null && $b['target_kuantitas_jumlah'] !== ''
                ? max(0, (int)$b['target_kuantitas_jumlah']) : null,
            cleanStr($b['satuan'] ?? 'Dokumen', 64, 'Dokumen'),
            cleanStr($b['indikator_waktu'] ?? '', 1000),
            max(1, min(365, (int)($b['target_hari_kerja'] ?? 3))),
            isset($b['is_active']) ? ($b['is_active'] ? 1 : 0) : 1,
        ];
        if (hasDbColumn($pdo, 'master_skp', 'target_kuantitas_teks')) {
            $sets[] = 'target_kuantitas_teks = ?';
            $vals[] = strOrNull($b['target_kuantitas_teks'] ?? null, 120);
        }
        if (hasDbColumn($pdo, 'master_skp', 'target_waktu_teks')) {
            $sets[] = 'target_waktu_teks = ?';
            $vals[] = strOrNull($b['target_waktu_teks'] ?? null, 120);
        }
        $vals[] = $s1;
        $vals[] = $uid;
        $pdo->prepare('UPDATE master_skp SET ' . implode(', ', $sets) . ' WHERE id = ? AND user_id = ?')->execute($vals);
        $g = $pdo->prepare('SELECT * FROM master_skp WHERE id = ? AND user_id = ?');
        $g->execute([$s1, $uid]);
        $row = $g->fetch();
        if (!$row) fail(404, 'RHK tidak ditemukan.');
        jsonResponse(200, ['ok' => true, 'item' => formatSkp($row)]);
    }

    if ($method === 'DELETE' && $s1 !== '') {
        $pdo->prepare('DELETE FROM master_skp WHERE id = ? AND user_id = ?')->execute([$s1, $uid]);
        jsonResponse(200, ['ok' => true]);
    }
}

// 9. Rencana Aksi Triwulanan
if ($s0 === 'rencana-aksi') {
    if ($method === 'POST' && $s1 === '') {
        $b = readJsonBody();
        $id = sanitizeClientId($b['id'] ?? null, 'ra');
        $skpId = cleanStr($b['skp_id'] ?? '', 64);
        assertOwned($pdo, 'master_skp', $skpId, $uid);
        $tw = max(1, min(4, (int)($b['triwulan'] ?? 1)));
        $status = in_array($b['status'] ?? '', ['Belum Mulai', 'Berjalan', 'Tercapai'], true)
            ? (string)$b['status'] : 'Belum Mulai';
        $pdo->prepare(
            'INSERT INTO rencana_aksi_triwulan (id, user_id, skp_id, tahun, triwulan, uraian_rencana_aksi, target_aksi, realisasi_aksi, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            $id, $uid, $skpId, max(2020, min(2100, (int)($b['tahun'] ?? gmdate('Y')))), $tw,
            cleanStr($b['uraian_rencana_aksi'] ?? '', 2000),
            cleanStr($b['target_aksi'] ?? '', 255),
            cleanStr($b['realisasi_aksi'] ?? '', 255),
            $status,
        ]);
        $g = $pdo->prepare('SELECT * FROM rencana_aksi_triwulan WHERE id = ? AND user_id = ?');
        $g->execute([$id, $uid]);
        jsonResponse(201, ['ok' => true, 'item' => formatRencanaAksi($g->fetch())]);
    }

    if (($method === 'PUT' || $method === 'PATCH') && $s1 !== '') {
        $b = readJsonBody();
        $skpId = cleanStr($b['skp_id'] ?? '', 64);
        assertOwned($pdo, 'master_skp', $skpId, $uid);
        $tw = max(1, min(4, (int)($b['triwulan'] ?? 1)));
        $status = in_array($b['status'] ?? '', ['Belum Mulai', 'Berjalan', 'Tercapai'], true)
            ? (string)$b['status'] : 'Belum Mulai';
        $pdo->prepare(
            'UPDATE rencana_aksi_triwulan SET skp_id = ?, tahun = ?, triwulan = ?, uraian_rencana_aksi = ?,
                target_aksi = ?, realisasi_aksi = ?, status = ? WHERE id = ? AND user_id = ?'
        )->execute([
            $skpId, max(2020, min(2100, (int)($b['tahun'] ?? gmdate('Y')))), $tw,
            cleanStr($b['uraian_rencana_aksi'] ?? '', 2000),
            cleanStr($b['target_aksi'] ?? '', 255),
            cleanStr($b['realisasi_aksi'] ?? '', 255),
            $status, $s1, $uid,
        ]);
        $g = $pdo->prepare('SELECT * FROM rencana_aksi_triwulan WHERE id = ? AND user_id = ?');
        $g->execute([$s1, $uid]);
        $row = $g->fetch();
        if (!$row) fail(404, 'Rencana aksi tidak ditemukan.');
        jsonResponse(200, ['ok' => true, 'item' => formatRencanaAksi($row)]);
    }

    if ($method === 'DELETE' && $s1 !== '') {
        $pdo->prepare('DELETE FROM rencana_aksi_triwulan WHERE id = ? AND user_id = ?')->execute([$s1, $uid]);
        jsonResponse(200, ['ok' => true]);
    }
}

// 10. RHK Historis Snapshot
if ($s0 === 'rhk-snapshots') {
    if ($method === 'POST' && $s1 === '') {
        $b = readJsonBody();
        $id = sanitizeClientId($b['id'] ?? null, 'snap');
        $skpId = cleanStr($b['skp_id'] ?? '', 64);
        assertOwned($pdo, 'master_skp', $skpId, $uid);
        $tipe = in_array($b['tipe_periode'] ?? '', ['bulanan', 'triwulanan', 'tahunan'], true)
            ? (string)$b['tipe_periode'] : 'bulanan';
        $pdo->prepare(
            'INSERT INTO rhk_historis_snapshot (id, user_id, skp_id, tipe_periode, label_periode, capaian_kuantitas_persen, rerata_waktu_hari_kerja)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            $id, $uid, $skpId, $tipe, cleanStr($b['label_periode'] ?? '', 80),
            max(0, min(1000, (float)($b['capaian_kuantitas_persen'] ?? 0))),
            max(0, min(365, (float)($b['rerata_waktu_hari_kerja'] ?? 0))),
        ]);
        $g = $pdo->prepare('SELECT * FROM rhk_historis_snapshot WHERE id = ? AND user_id = ?');
        $g->execute([$id, $uid]);
        jsonResponse(201, ['ok' => true, 'item' => formatSnapshot($g->fetch())]);
    }

    if (($method === 'PUT' || $method === 'PATCH') && $s1 !== '') {
        $b = readJsonBody();
        $skpId = cleanStr($b['skp_id'] ?? '', 64);
        assertOwned($pdo, 'master_skp', $skpId, $uid);
        $tipe = in_array($b['tipe_periode'] ?? '', ['bulanan', 'triwulanan', 'tahunan'], true)
            ? (string)$b['tipe_periode'] : 'bulanan';
        $pdo->prepare(
            'UPDATE rhk_historis_snapshot SET skp_id = ?, tipe_periode = ?, label_periode = ?,
                capaian_kuantitas_persen = ?, rerata_waktu_hari_kerja = ? WHERE id = ? AND user_id = ?'
        )->execute([
            $skpId, $tipe, cleanStr($b['label_periode'] ?? '', 80),
            max(0, min(1000, (float)($b['capaian_kuantitas_persen'] ?? 0))),
            max(0, min(365, (float)($b['rerata_waktu_hari_kerja'] ?? 0))),
            $s1, $uid,
        ]);
        $g = $pdo->prepare('SELECT * FROM rhk_historis_snapshot WHERE id = ? AND user_id = ?');
        $g->execute([$s1, $uid]);
        $row = $g->fetch();
        if (!$row) fail(404, 'Baseline tidak ditemukan.');
        jsonResponse(200, ['ok' => true, 'item' => formatSnapshot($row)]);
    }

    if ($method === 'DELETE' && $s1 !== '') {
        $pdo->prepare('DELETE FROM rhk_historis_snapshot WHERE id = ? AND user_id = ?')->execute([$s1, $uid]);
        jsonResponse(200, ['ok' => true]);
    }
}

// 11. Master Tim Kerja
if ($s0 === 'master-tim') {
    if ($method === 'POST' && $s1 === '') {
        $b = readJsonBody();
        $id = sanitizeClientId($b['id'] ?? null, 'tim');
        $status = ($b['status'] ?? '') === 'Selesai' ? 'Selesai' : 'Aktif';
        $pdo->prepare(
            'INSERT INTO master_tim (id, user_id, nama_tim, nomor_sk, peran, deskripsi_tugas, periode_mulai, periode_selesai, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            $id, $uid, cleanStr($b['nama_tim'] ?? '', 255), cleanStr($b['nomor_sk'] ?? '', 120),
            cleanStr($b['peran'] ?? '', 120), cleanStr($b['deskripsi_tugas'] ?? '', 2000),
            toMysqlDate($b['periode_mulai'] ?? null), toMysqlDate($b['periode_selesai'] ?? null), $status,
        ]);
        $g = $pdo->prepare('SELECT * FROM master_tim WHERE id = ? AND user_id = ?');
        $g->execute([$id, $uid]);
        jsonResponse(201, ['ok' => true, 'item' => formatTim($g->fetch())]);
    }

    if (($method === 'PUT' || $method === 'PATCH') && $s1 !== '') {
        $b = readJsonBody();
        $status = ($b['status'] ?? '') === 'Selesai' ? 'Selesai' : 'Aktif';
        $pdo->prepare(
            'UPDATE master_tim SET nama_tim = ?, nomor_sk = ?, peran = ?, deskripsi_tugas = ?,
                periode_mulai = ?, periode_selesai = ?, status = ? WHERE id = ? AND user_id = ?'
        )->execute([
            cleanStr($b['nama_tim'] ?? '', 255), cleanStr($b['nomor_sk'] ?? '', 120),
            cleanStr($b['peran'] ?? '', 120), cleanStr($b['deskripsi_tugas'] ?? '', 2000),
            toMysqlDate($b['periode_mulai'] ?? null), toMysqlDate($b['periode_selesai'] ?? null),
            $status, $s1, $uid,
        ]);
        $g = $pdo->prepare('SELECT * FROM master_tim WHERE id = ? AND user_id = ?');
        $g->execute([$s1, $uid]);
        $row = $g->fetch();
        if (!$row) fail(404, 'Tim kerja tidak ditemukan.');
        jsonResponse(200, ['ok' => true, 'item' => formatTim($row)]);
    }

    if ($method === 'DELETE' && $s1 !== '') {
        $pdo->prepare('DELETE FROM master_tim WHERE id = ? AND user_id = ?')->execute([$s1, $uid]);
        jsonResponse(200, ['ok' => true]);
    }
}

// 12. Tugas Aktif & Arsip
if ($s0 === 'tugas') {
    $validSumber = ['Disposisi', 'Inisiatif Sendiri', 'Penugasan Tim Kerja'];
    $validKategori = ['SKP Utama', 'Tugas Tambahan / Kepanitiaan', 'Tim Kerja'];
    $validStatus = ['Belum Mulai', 'Sedang Dikerjakan', 'Menunggu Paraf / Reviu', 'Revisi', 'Selesai'];

    if ($method === 'POST' && $s1 === '') {
        $b = readJsonBody();
        $id = sanitizeClientId($b['id'] ?? null, 'tgs');
        $skpId = strOrNull($b['skp_id'] ?? null, 64);
        $timId = strOrNull($b['tim_id'] ?? null, 64);
        if ($skpId !== null) assertOwned($pdo, 'master_skp', $skpId, $uid);
        if ($timId !== null) assertOwned($pdo, 'master_tim', $timId, $uid);

        $judul = cleanStr($b['judul_pekerjaan'] ?? '', 255);
        if ($judul === '') fail(400, 'Judul pekerjaan wajib diisi.');

        $sumber = in_array($b['sumber_tugas'] ?? '', $validSumber, true) ? (string)$b['sumber_tugas'] : 'Disposisi';
        $kategori = in_array($b['kategori'] ?? '', $validKategori, true) ? (string)$b['kategori'] : 'SKP Utama';
        $status = in_array($b['status'] ?? '', $validStatus, true) ? (string)$b['status'] : 'Belum Mulai';

        $pdo->prepare(
            'INSERT INTO tugas_aktif (
                id, user_id, judul_pekerjaan, deskripsi, sumber_tugas, asal_disposisi, nomor_surat, tanggal_surat,
                kategori, skp_id, tim_id, target_hari_kerja_override, tanggal_masuk, tanggal_mulai_rencana,
                fokus_hari_ini, urutan_fokus, status, progress_persen, total_menit_kerja,
                durasi_kerja_internal_hari, waktu_tunggu_eksternal_hari, total_lead_time_hari,
                deadline_est, selesai_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            $id, $uid, $judul, cleanStr($b['deskripsi'] ?? '', 4000), $sumber,
            strOrNull($b['asal_disposisi'] ?? null, 180), strOrNull($b['nomor_surat'] ?? null, 120),
            toMysqlDate($b['tanggal_surat'] ?? null), $kategori, $skpId, $timId,
            isset($b['target_hari_kerja_override']) && $b['target_hari_kerja_override'] !== null && $b['target_hari_kerja_override'] !== ''
                ? max(1, min(365, (int)$b['target_hari_kerja_override'])) : null,
            toMysqlDateTime($b['tanggal_masuk'] ?? null, true),
            toMysqlDate($b['tanggal_mulai_rencana'] ?? null),
            !empty($b['fokus_hari_ini']) ? 1 : 0,
            (int)($b['urutan_fokus'] ?? 0),
            $status,
            max(0, min(100, (int)($b['progress_persen'] ?? 0))),
            max(0, (int)($b['total_menit_kerja'] ?? 0)),
            max(0, (float)($b['durasi_kerja_internal_hari'] ?? 0)),
            max(0, (float)($b['waktu_tunggu_eksternal_hari'] ?? 0)),
            max(0, (float)($b['total_lead_time_hari'] ?? 0)),
            toMysqlDate($b['deadline_est'] ?? null),
            toMysqlDateTime($b['selesai_at'] ?? null, false),
        ]);
        $g = $pdo->prepare('SELECT * FROM tugas_aktif WHERE id = ? AND user_id = ?');
        $g->execute([$id, $uid]);
        jsonResponse(201, ['ok' => true, 'item' => formatTugas($g->fetch())]);
    }

    if (($method === 'PUT' || $method === 'PATCH') && $s1 !== '') {
        $g0 = $pdo->prepare('SELECT * FROM tugas_aktif WHERE id = ? AND user_id = ? LIMIT 1');
        $g0->execute([$s1, $uid]);
        $curr = $g0->fetch();
        if (!$curr) fail(404, 'Tugas tidak ditemukan.');

        $b = readJsonBody();
        $skpId = array_key_exists('skp_id', $b) ? strOrNull($b['skp_id'], 64) : $curr['skp_id'];
        $timId = array_key_exists('tim_id', $b) ? strOrNull($b['tim_id'], 64) : $curr['tim_id'];
        if ($skpId !== null) assertOwned($pdo, 'master_skp', $skpId, $uid);
        if ($timId !== null) assertOwned($pdo, 'master_tim', $timId, $uid);

        $judul = array_key_exists('judul_pekerjaan', $b) ? cleanStr($b['judul_pekerjaan'], 255) : (string)$curr['judul_pekerjaan'];
        if ($judul === '') fail(400, 'Judul pekerjaan tidak boleh kosong.');

        $sumber = isset($b['sumber_tugas']) && in_array($b['sumber_tugas'], $validSumber, true)
            ? (string)$b['sumber_tugas'] : (string)$curr['sumber_tugas'];
        $kategori = isset($b['kategori']) && in_array($b['kategori'], $validKategori, true)
            ? (string)$b['kategori'] : (string)$curr['kategori'];
        $status = isset($b['status']) && in_array($b['status'], $validStatus, true)
            ? (string)$b['status'] : (string)$curr['status'];

        $pdo->prepare(
            'UPDATE tugas_aktif SET
                judul_pekerjaan = ?, deskripsi = ?, sumber_tugas = ?, asal_disposisi = ?,
                nomor_surat = ?, tanggal_surat = ?, kategori = ?, skp_id = ?, tim_id = ?,
                target_hari_kerja_override = ?, tanggal_masuk = ?, tanggal_mulai_rencana = ?,
                fokus_hari_ini = ?, urutan_fokus = ?, status = ?, progress_persen = ?,
                total_menit_kerja = ?, durasi_kerja_internal_hari = ?, waktu_tunggu_eksternal_hari = ?,
                total_lead_time_hari = ?, deadline_est = ?, selesai_at = ?
             WHERE id = ? AND user_id = ?'
        )->execute([
            $judul,
            array_key_exists('deskripsi', $b) ? cleanStr($b['deskripsi'], 4000) : $curr['deskripsi'],
            $sumber,
            array_key_exists('asal_disposisi', $b) ? strOrNull($b['asal_disposisi'], 180) : $curr['asal_disposisi'],
            array_key_exists('nomor_surat', $b) ? strOrNull($b['nomor_surat'], 120) : $curr['nomor_surat'],
            array_key_exists('tanggal_surat', $b) ? toMysqlDate($b['tanggal_surat']) : $curr['tanggal_surat'],
            $kategori, $skpId, $timId,
            array_key_exists('target_hari_kerja_override', $b)
                ? ($b['target_hari_kerja_override'] !== null && $b['target_hari_kerja_override'] !== '' ? max(1, min(365, (int)$b['target_hari_kerja_override'])) : null)
                : $curr['target_hari_kerja_override'],
            array_key_exists('tanggal_masuk', $b) ? toMysqlDateTime($b['tanggal_masuk'], true) : $curr['tanggal_masuk'],
            array_key_exists('tanggal_mulai_rencana', $b) ? toMysqlDate($b['tanggal_mulai_rencana']) : $curr['tanggal_mulai_rencana'],
            array_key_exists('fokus_hari_ini', $b) ? (!empty($b['fokus_hari_ini']) ? 1 : 0) : $curr['fokus_hari_ini'],
            array_key_exists('urutan_fokus', $b) ? (int)$b['urutan_fokus'] : $curr['urutan_fokus'],
            $status,
            array_key_exists('progress_persen', $b) ? max(0, min(100, (int)$b['progress_persen'])) : $curr['progress_persen'],
            array_key_exists('total_menit_kerja', $b) ? max(0, (int)$b['total_menit_kerja']) : $curr['total_menit_kerja'],
            array_key_exists('durasi_kerja_internal_hari', $b) ? max(0, (float)$b['durasi_kerja_internal_hari']) : $curr['durasi_kerja_internal_hari'],
            array_key_exists('waktu_tunggu_eksternal_hari', $b) ? max(0, (float)$b['waktu_tunggu_eksternal_hari']) : $curr['waktu_tunggu_eksternal_hari'],
            array_key_exists('total_lead_time_hari', $b) ? max(0, (float)$b['total_lead_time_hari']) : $curr['total_lead_time_hari'],
            array_key_exists('deadline_est', $b) ? toMysqlDate($b['deadline_est']) : $curr['deadline_est'],
            array_key_exists('selesai_at', $b) ? toMysqlDateTime($b['selesai_at'], false) : $curr['selesai_at'],
            $s1, $uid,
        ]);
        $g0->execute([$s1, $uid]);
        jsonResponse(200, ['ok' => true, 'item' => formatTugas($g0->fetch())]);
    }

    if ($method === 'DELETE' && $s1 !== '') {
        $pdo->prepare('DELETE FROM tugas_aktif WHERE id = ? AND user_id = ?')->execute([$s1, $uid]);
        jsonResponse(200, ['ok' => true]);
    }
}

// 13. Sesi Kerja (Stopwatch & Manual)
if ($s0 === 'sesi-kerja') {
    if ($method === 'POST' && $s1 === '') {
        $b = readJsonBody();
        $id = sanitizeClientId($b['id'] ?? null, 'ses');
        $tugasId = cleanStr($b['tugas_id'] ?? '', 64);
        assertOwned($pdo, 'tugas_aktif', $tugasId, $uid);
        $pdo->prepare(
            'INSERT INTO sesi_kerja (id, user_id, tugas_id, waktu_mulai, waktu_selesai, durasi_menit, catatan_sesi, is_manual_edit)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            $id, $uid, $tugasId,
            toMysqlDateTime($b['waktu_mulai'] ?? null, true),
            toMysqlDateTime($b['waktu_selesai'] ?? null, false),
            isset($b['durasi_menit']) && $b['durasi_menit'] !== null ? max(0, (int)$b['durasi_menit']) : null,
            strOrNull($b['catatan_sesi'] ?? null, 2000),
            !empty($b['is_manual_edit']) ? 1 : 0,
        ]);
        $g = $pdo->prepare('SELECT * FROM sesi_kerja WHERE id = ? AND user_id = ?');
        $g->execute([$id, $uid]);
        jsonResponse(201, ['ok' => true, 'item' => formatSesi($g->fetch())]);
    }

    if (($method === 'PUT' || $method === 'PATCH') && $s1 !== '') {
        $g0 = $pdo->prepare('SELECT * FROM sesi_kerja WHERE id = ? AND user_id = ? LIMIT 1');
        $g0->execute([$s1, $uid]);
        $curr = $g0->fetch();
        if (!$curr) fail(404, 'Sesi kerja tidak ditemukan.');

        $b = readJsonBody();
        $tugasId = isset($b['tugas_id']) ? cleanStr($b['tugas_id'], 64) : (string)$curr['tugas_id'];
        assertOwned($pdo, 'tugas_aktif', $tugasId, $uid);
        $pdo->prepare(
            'UPDATE sesi_kerja SET tugas_id = ?, waktu_mulai = ?, waktu_selesai = ?,
                durasi_menit = ?, catatan_sesi = ?, is_manual_edit = ?
             WHERE id = ? AND user_id = ?'
        )->execute([
            $tugasId,
            array_key_exists('waktu_mulai', $b) ? toMysqlDateTime($b['waktu_mulai'], true) : $curr['waktu_mulai'],
            array_key_exists('waktu_selesai', $b) ? toMysqlDateTime($b['waktu_selesai'], false) : $curr['waktu_selesai'],
            array_key_exists('durasi_menit', $b)
                ? ($b['durasi_menit'] !== null ? max(0, (int)$b['durasi_menit']) : null)
                : $curr['durasi_menit'],
            array_key_exists('catatan_sesi', $b) ? strOrNull($b['catatan_sesi'], 2000) : $curr['catatan_sesi'],
            array_key_exists('is_manual_edit', $b) ? (!empty($b['is_manual_edit']) ? 1 : 0) : $curr['is_manual_edit'],
            $s1, $uid,
        ]);
        $g0->execute([$s1, $uid]);
        jsonResponse(200, ['ok' => true, 'item' => formatSesi($g0->fetch())]);
    }

    if ($method === 'DELETE' && $s1 !== '') {
        $pdo->prepare('DELETE FROM sesi_kerja WHERE id = ? AND user_id = ?')->execute([$s1, $uid]);
        jsonResponse(200, ['ok' => true]);
    }
}

// 14. Log Status
if ($s0 === 'log-status') {
    if ($method === 'POST' && $s1 === '') {
        $b = readJsonBody();
        $id = sanitizeClientId($b['id'] ?? null, 'log');
        $tugasId = cleanStr($b['tugas_id'] ?? '', 64);
        assertOwned($pdo, 'tugas_aktif', $tugasId, $uid);
        $pdo->prepare(
            'INSERT INTO log_status (id, user_id, tugas_id, status_lama, status_baru, berubah_at, catatan)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            $id, $uid, $tugasId,
            strOrNull($b['status_lama'] ?? null, 40),
            cleanStr($b['status_baru'] ?? '', 40),
            toMysqlDateTime($b['berubah_at'] ?? null, true),
            strOrNull($b['catatan'] ?? null, 2000),
        ]);
        $g = $pdo->prepare('SELECT * FROM log_status WHERE id = ? AND user_id = ?');
        $g->execute([$id, $uid]);
        jsonResponse(201, ['ok' => true, 'item' => formatLog($g->fetch())]);
    }
}

// 15. Bukti Dukung
if ($s0 === 'bukti-dukung') {
    if ($method === 'POST' && $s1 === '') {
        $b = readJsonBody();
        $id = sanitizeClientId($b['id'] ?? null, 'bkt');
        $tugasId = cleanStr($b['tugas_id'] ?? '', 64);
        assertOwned($pdo, 'tugas_aktif', $tugasId, $uid);
        $sesiId = strOrNull($b['sesi_id'] ?? null, 64);
        if ($sesiId !== null) assertOwned($pdo, 'sesi_kerja', $sesiId, $uid);
        $url = safeUrl($b['web_url'] ?? null);
        if ($url === null) fail(400, 'Tautan bukti dukung harus menggunakan http:// atau https://.');
        $sumber = ($b['sumber'] ?? '') === 'manual_link' ? 'manual_link' : 'onedrive_upload';
        $pdo->prepare(
            'INSERT INTO bukti_dukung (id, user_id, tugas_id, sesi_id, sumber, nama_file_asli, nama_file_standar,
                ukuran_bytes, mime_type, onedrive_item_id, onedrive_path, web_url, uploaded_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            $id, $uid, $tugasId, $sesiId, $sumber,
            cleanStr($b['nama_file_asli'] ?? '', 255),
            cleanStr($b['nama_file_standar'] ?? '', 255),
            max(0, (int)($b['ukuran_bytes'] ?? 0)),
            cleanStr($b['mime_type'] ?? 'application/octet-stream', 160, 'application/octet-stream'),
            strOrNull($b['onedrive_item_id'] ?? null, 180),
            strOrNull($b['onedrive_path'] ?? null, 500),
            $url,
            toMysqlDateTime($b['uploaded_at'] ?? null, true),
        ]);
        $g = $pdo->prepare('SELECT * FROM bukti_dukung WHERE id = ? AND user_id = ?');
        $g->execute([$id, $uid]);
        jsonResponse(201, ['ok' => true, 'item' => formatBukti($g->fetch())]);
    }

    if ($method === 'DELETE' && $s1 !== '') {
        $pdo->prepare('DELETE FROM bukti_dukung WHERE id = ? AND user_id = ?')->execute([$s1, $uid]);
        jsonResponse(200, ['ok' => true]);
    }
}

// 16. Riwayat Absensi
if ($s0 === 'riwayat-absensi') {
    if ($method === 'POST' && $s1 === '') {
        $b = readJsonBody();
        $id = sanitizeClientId($b['id'] ?? null, 'abs');
        $jenis = in_array($b['jenis_absen'] ?? '', ['Masuk', 'Pulang', 'Dinas Luar', 'Kegiatan'], true)
            ? (string)$b['jenis_absen'] : 'Masuk';
        $url = isset($b['web_url']) ? safeUrl($b['web_url']) : null;
        $pdo->prepare(
            'INSERT INTO riwayat_absensi (id, user_id, jenis_absen, waktu_absen, latitude, longitude,
                lokasi_teks, catatan, nama_file_standar, onedrive_item_id, onedrive_path, web_url)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            $id, $uid, $jenis, toMysqlDateTime($b['waktu_absen'] ?? null, true),
            isset($b['latitude']) && is_numeric($b['latitude']) ? (float)$b['latitude'] : null,
            isset($b['longitude']) && is_numeric($b['longitude']) ? (float)$b['longitude'] : null,
            cleanStr($b['lokasi_teks'] ?? '', 255),
            strOrNull($b['catatan'] ?? null, 2000),
            cleanStr($b['nama_file_standar'] ?? '', 255),
            strOrNull($b['onedrive_item_id'] ?? null, 180),
            strOrNull($b['onedrive_path'] ?? null, 500),
            $url,
        ]);
        $g = $pdo->prepare('SELECT * FROM riwayat_absensi WHERE id = ? AND user_id = ?');
        $g->execute([$id, $uid]);
        jsonResponse(201, ['ok' => true, 'item' => formatAbsensi($g->fetch())]);
    }

    if ($method === 'DELETE' && $s1 !== '') {
        $pdo->prepare('DELETE FROM riwayat_absensi WHERE id = ? AND user_id = ?')->execute([$s1, $uid]);
        jsonResponse(200, ['ok' => true]);
    }
}

fail(404, 'Endpoint API tidak ditemukan.');
