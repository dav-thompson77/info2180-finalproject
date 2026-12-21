<?php
declare(strict_types=1);

function api_start(): void
{
    if (session_status() !== PHP_SESSION_ACTIVE) {
        session_set_cookie_params([
            'httponly' => true,
            'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
            'samesite' => 'Lax',
            'path' => '/',
        ]);
        session_start();
    }
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
}

function api_db(): PDO
{
    static $connection = null;
    if ($connection === null) {
        require_once dirname(__DIR__) . '/database.php';
        if (!isset($conn) || !$conn instanceof PDO) {
            throw new RuntimeException('Database connection is unavailable.');
        }
        $connection = $conn;
    }
    return $connection;
}

function api_execute(callable $handler): void
{
    api_start();
    try {
        $handler();
    } catch (Throwable $exception) {
        error_log((string) $exception);
        api_fail('The server could not complete the request.', 500);
    }
}

function api_json(array $payload, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function api_ok($data = null, int $status = 200): void
{
    api_json(['success' => true, 'data' => $data], $status);
}

function api_fail(string $message, int $status = 400, ?array $errors = null): void
{
    $payload = ['success' => false];
    if ($errors !== null) {
        $payload['errors'] = $errors;
    } else {
        $payload['message'] = $message;
    }
    api_json($payload, $status);
}

function api_input(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return $_POST;
    }
    $data = json_decode($raw, true);
    if (!is_array($data)) {
        api_fail('Request data must be valid JSON.');
    }
    return $data;
}

function api_text(array $data, string $key, int $maxLength, array &$errors, bool $required = true): string
{
    $value = $data[$key] ?? '';
    if (!is_string($value) && !is_numeric($value)) {
        $errors[$key] = 'Enter a valid value.';
        return '';
    }
    $value = trim((string) $value);
    $value = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $value) ?? '';
    if ($required && $value === '') {
        $errors[$key] = 'This field is required.';
    } elseif (preg_match_all('/./us', $value, $characters) > $maxLength) {
        $errors[$key] = "Use no more than {$maxLength} characters.";
    }
    return $value;
}

function api_current_user(): array
{
    $id = $_SESSION['user_id'] ?? null;
    if (!is_int($id) && !ctype_digit((string) $id)) {
        api_fail('Please log in to continue.', 401);
    }
    $statement = api_db()->prepare('SELECT id, firstname, lastname, email, role FROM users WHERE id = ?');
    $statement->execute([(int) $id]);
    $user = $statement->fetch(PDO::FETCH_ASSOC);
    if (!$user) {
        $_SESSION = [];
        api_fail('Please log in to continue.', 401);
    }
    return $user;
}

function api_require_admin(): array
{
    $user = api_current_user();
    if ($user['role'] !== 'Admin') {
        api_fail('Administrator access is required.', 403);
    }
    return $user;
}

function api_name(array $user): string
{
    return trim($user['firstname'] . ' ' . $user['lastname']);
}

function api_validate_email(string $email, array &$errors): void
{
    if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        $errors['email'] = 'Enter a valid email address.';
    }
}

function api_validate_allowed(string $value, string $field, array $allowed, array &$errors): void
{
    if ($value !== '' && !in_array($value, $allowed, true)) {
        $errors[$field] = 'Choose a valid option.';
    }
}

function api_send_validation_errors(array $errors): void
{
    if ($errors) {
        api_fail('Please correct the highlighted fields.', 422, $errors);
    }
}
