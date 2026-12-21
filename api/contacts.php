<?php
require_once __DIR__ . '/_common.php';

api_execute(function (): void {
    api_current_user();
    $filter = $_GET['filter'] ?? 'all';
    if (!is_string($filter) || !in_array($filter, ['all', 'sales', 'support', 'mine'], true)) {
        api_fail('Choose a valid contacts filter.');
    }
    $sql = 'SELECT c.id, c.title, c.firstname, c.lastname, c.email, c.company, c.type
            FROM contacts c';
    $params = [];
    if ($filter === 'sales') {
        $sql .= " WHERE c.type = 'Sales Lead'";
    } elseif ($filter === 'support') {
        $sql .= " WHERE c.type = 'Support'";
    } elseif ($filter === 'mine') {
        $sql .= ' WHERE c.assigned_to = ?';
        $params[] = (int) $_SESSION['user_id'];
    }
    $sql .= ' ORDER BY c.created_at DESC, c.id DESC';
    $statement = api_db()->prepare($sql);
    $statement->execute($params);
    api_ok($statement->fetchAll(PDO::FETCH_ASSOC));
});
