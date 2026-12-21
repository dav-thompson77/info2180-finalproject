<?php
require_once __DIR__ . '/_common.php';

api_execute(function (): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        api_fail('Use POST for this request.', 405);
    }
    $user = api_current_user();
    $data = api_input();
    $errors = [];
    $contactId = filter_var($data['contact_id'] ?? null, FILTER_VALIDATE_INT);
    if (!$contactId || $contactId < 1) {
        $errors['contact_id'] = 'Enter a valid contact ID.';
    }
    $comment = api_text($data, 'comment', 5000, $errors);
    api_send_validation_errors($errors);

    $db = api_db();
    $exists = $db->prepare('SELECT id FROM contacts WHERE id = ?');
    $exists->execute([$contactId]);
    if (!$exists->fetchColumn()) {
        api_fail('Contact not found.', 404);
    }
    $db->beginTransaction();
    try {
        $note = $db->prepare('INSERT INTO notes (contact_id, comment, created_by, created_at) VALUES (?, ?, ?, NOW())');
        $note->execute([$contactId, $comment, $user['id']]);
        $update = $db->prepare('UPDATE contacts SET updated_at = NOW() WHERE id = ?');
        $update->execute([$contactId]);
        $noteId = (int) $db->lastInsertId();
        $db->commit();
    } catch (Throwable $exception) {
        if ($db->inTransaction()) {
            $db->rollBack();
        }
        throw $exception;
    }
    api_ok(['id' => $noteId], 201);
});
