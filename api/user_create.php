<?php
require_once __DIR__ . '/_common.php';

api_execute(function (): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        api_fail('Use POST for this request.', 405);
    }
    api_require_admin();
    $data = api_input();
    $errors = [];
    $firstname = api_text($data, 'firstname', 50, $errors);
    $lastname = api_text($data, 'lastname', 50, $errors);
    $email = strtolower(api_text($data, 'email', 255, $errors));
    $role = api_text($data, 'role', 20, $errors);
    $password = $data['password'] ?? '';
    if (!is_string($password) || $password === '') {
        $errors['password'] = 'Enter a password.';
        $password = '';
    } elseif (!preg_match('/^(?=.*[A-Za-z])(?=.*\d)(?=.*[A-Z]).{8,}$/', $password)) {
        $errors['password'] = 'Use at least 8 characters, including a letter, a number, and an uppercase letter.';
    }
    api_validate_email($email, $errors);
    api_validate_allowed($role, 'role', ['Member', 'Admin'], $errors);
    api_send_validation_errors($errors);

    $duplicate = api_db()->prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1');
    $duplicate->execute([$email]);
    if ($duplicate->fetchColumn()) {
        api_fail('That email address is already in use.', 422, ['email' => 'That email address is already in use.']);
    }
    try {
        $statement = api_db()->prepare('INSERT INTO users (firstname, lastname, password, email, role, created_at) VALUES (?, ?, ?, ?, ?, NOW())');
        $statement->execute([$firstname, $lastname, password_hash($password, PASSWORD_DEFAULT), $email, $role]);
    } catch (PDOException $exception) {
        if ($exception->getCode() === '23000') {
            api_fail('That email address is already in use.', 422, ['email' => 'That email address is already in use.']);
        }
        throw $exception;
    }
    api_ok(['id' => (int) api_db()->lastInsertId()], 201);
});
