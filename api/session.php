<?php
require_once __DIR__ . '/_common.php';

api_execute(function (): void {
    $id = $_SESSION['user_id'] ?? null;
    if (!is_int($id) && !ctype_digit((string) $id)) {
        api_ok(['logged_in' => false]);
    }
    $statement = api_db()->prepare('SELECT id, firstname, lastname, email, role FROM users WHERE id = ?');
    $statement->execute([(int) $id]);
    $user = $statement->fetch(PDO::FETCH_ASSOC);
    if (!$user) {
        $_SESSION = [];
        api_ok(['logged_in' => false]);
    }
    api_ok([
        'logged_in' => true,
        'user' => [
            'id' => (int) $user['id'],
            'name' => api_name($user),
            'role' => $user['role'],
        ],
    ]);
});
