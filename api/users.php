<?php
require_once __DIR__ . '/_common.php';

api_execute(function (): void {
    $for = $_GET['for'] ?? null;
    if ($for === 'dropdown') {
        api_current_user();
        $statement = api_db()->query('SELECT id, firstname, lastname FROM users ORDER BY firstname, lastname');
        api_ok($statement->fetchAll(PDO::FETCH_ASSOC));
    }
    api_require_admin();
    $statement = api_db()->query('SELECT id, firstname, lastname, email, role, created_at FROM users ORDER BY created_at DESC, id DESC');
    api_ok($statement->fetchAll(PDO::FETCH_ASSOC));
});
