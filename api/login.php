<?php
require_once __DIR__ . '/_common.php';

api_execute(function (): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        api_fail('Use POST for this request.', 405);
    }
    $data = api_input();
    $errors = [];
    $email = strtolower(api_text($data, 'email', 255, $errors));
    $password = $data['password'] ?? '';
    if (!is_string($password) || $password === '') {
        $errors['password'] = 'Enter your password.';
        $password = '';
    }
    api_validate_email($email, $errors);
    api_send_validation_errors($errors);

    $statement = api_db()->prepare('SELECT id, firstname, lastname, email, password, role FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1');
    $statement->execute([$email]);
    $user = $statement->fetch(PDO::FETCH_ASSOC);
    if (!$user || !password_verify($password, $user['password'])) {
        api_fail('The email or password is incorrect.', 401);
    }

    session_regenerate_id(true);
    $_SESSION['user_id'] = (int) $user['id'];
    api_ok([
        'logged_in' => true,
        'user' => [
            'id' => (int) $user['id'],
            'name' => api_name($user),
            'role' => $user['role'],
        ],
    ]);
});
