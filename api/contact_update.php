<?php
require_once __DIR__ . '/_common.php';

api_execute(function (): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        api_fail('Use POST for this request.', 405);
    }
    $user = api_current_user();
    $data = api_input();
    $errors = [];
    $action = api_text($data, 'action', 30, $errors);
    $contactId = filter_var($data['contact_id'] ?? null, FILTER_VALIDATE_INT);
    if (!$contactId || $contactId < 1) {
        $errors['contact_id'] = 'Enter a valid contact ID.';
    }
    api_validate_allowed($action, 'action', ['assign_me', 'switch_type'], $errors);
    api_send_validation_errors($errors);

    $db = api_db();
    $contact = $db->prepare('SELECT id, type FROM contacts WHERE id = ?');
    $contact->execute([$contactId]);
    $existing = $contact->fetch(PDO::FETCH_ASSOC);
    if (!$existing) {
        api_fail('Contact not found.', 404);
    }
    if ($action === 'assign_me') {
        $update = $db->prepare('UPDATE contacts SET assigned_to = ?, updated_at = NOW() WHERE id = ?');
        $update->execute([$user['id'], $contactId]);
    } else {
        $newType = $existing['type'] === 'Support' ? 'Sales Lead' : 'Support';
        $update = $db->prepare('UPDATE contacts SET type = ?, updated_at = NOW() WHERE id = ?');
        $update->execute([$newType, $contactId]);
    }
    api_ok(['updated' => true]);
});
