<?php
require_once __DIR__ . '/_common.php';

api_execute(function (): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        api_fail('Use POST for this request.', 405);
    }
    $user = api_current_user();
    $data = api_input();
    $errors = [];
    $title = api_text($data, 'title', 10, $errors);
    $firstname = api_text($data, 'firstname', 50, $errors);
    $lastname = api_text($data, 'lastname', 50, $errors);
    $email = strtolower(api_text($data, 'email', 255, $errors));
    $telephone = api_text($data, 'telephone', 20, $errors);
    $company = api_text($data, 'company', 100, $errors);
    $type = api_text($data, 'type', 20, $errors);
    $assignedTo = filter_var($data['assigned_to'] ?? null, FILTER_VALIDATE_INT);
    if (!$assignedTo || $assignedTo < 1) {
        $errors['assigned_to'] = 'Choose a valid user.';
    }
    if ($telephone !== '' && !preg_match('/^\+?[0-9][0-9 .-]{4,19}$/', $telephone)) {
        $errors['telephone'] = 'Enter a valid telephone number.';
    }
    api_validate_email($email, $errors);
    api_validate_allowed($title, 'title', ['Mr', 'Mrs', 'Ms', 'Dr', 'Prof'], $errors);
    api_validate_allowed($type, 'type', ['Sales Lead', 'Support'], $errors);

    if ($assignedTo) {
        $assignee = api_db()->prepare('SELECT id FROM users WHERE id = ?');
        $assignee->execute([$assignedTo]);
        if (!$assignee->fetchColumn()) {
            $errors['assigned_to'] = 'Choose an existing user.';
        }
    }
    api_send_validation_errors($errors);

    $statement = api_db()->prepare(
        'INSERT INTO contacts (title, firstname, lastname, email, telephone, company, type, assigned_to, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())'
    );
    $statement->execute([$title, $firstname, $lastname, $email, $telephone, $company, $type, $assignedTo, $user['id']]);
    api_ok(['id' => (int) api_db()->lastInsertId()], 201);
});
