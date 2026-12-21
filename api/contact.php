<?php
require_once __DIR__ . '/_common.php';

api_execute(function (): void {
    api_current_user();
    $id = filter_input(INPUT_GET, 'id', FILTER_VALIDATE_INT);
    if (!$id || $id < 1) {
        api_fail('Enter a valid contact ID.', 422, ['id' => 'Enter a valid contact ID.']);
    }
    $statement = api_db()->prepare(
        'SELECT c.id, c.title, c.firstname, c.lastname, c.email, c.telephone, c.company, c.type,
                c.assigned_to, c.created_by, c.created_at, c.updated_at,
                CONCAT(creator.firstname, \' \', creator.lastname) AS created_by_name,
                CONCAT(assignee.firstname, \' \', assignee.lastname) AS assigned_to_name
         FROM contacts c
         JOIN users creator ON creator.id = c.created_by
         JOIN users assignee ON assignee.id = c.assigned_to
         WHERE c.id = ?'
    );
    $statement->execute([$id]);
    $contact = $statement->fetch(PDO::FETCH_ASSOC);
    if (!$contact) {
        api_fail('Contact not found.', 404);
    }
    $notes = api_db()->prepare(
        'SELECT n.id, n.comment, n.created_at, n.created_by,
                CONCAT(u.firstname, \' \', u.lastname) AS author_name
         FROM notes n
         JOIN users u ON u.id = n.created_by
         WHERE n.contact_id = ?
         ORDER BY n.created_at ASC, n.id ASC'
    );
    $notes->execute([$id]);
    $contact['notes'] = $notes->fetchAll(PDO::FETCH_ASSOC);
    api_ok($contact);
});
