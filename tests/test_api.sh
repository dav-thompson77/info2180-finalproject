#!/usr/bin/env bash
set -u

BASE_URL="${BASE_URL:-http://127.0.0.1:8000}"
COOKIE_JAR="$(mktemp)"
RESPONSE="$(mktemp)"
STAMP="$(date +%s)-${RANDOM}"
MEMBER_EMAIL="api-test-${STAMP}@example.test"
trap 'rm -f "$COOKIE_JAR" "$RESPONSE"' EXIT

passed=0
failed=0
LAST_STATUS=""

request() {
  local label="$1" expected_status="$2"
  shift 2
  local target
  if [[ "$#" -eq 0 ]]; then
    if [[ "$LAST_STATUS" == "$expected_status" ]] && python3 - "$RESPONSE" <<'PY'
import json, sys
try:
    value = json.load(open(sys.argv[1], encoding="utf-8"))
    assert isinstance(value, dict) and isinstance(value.get("success"), bool)
except Exception:
    sys.exit(1)
PY
    then
      printf 'PASS %s (HTTP %s)\n' "$label" "$LAST_STATUS"
      passed=$((passed + 1))
    else
      printf 'FAIL %s (expected HTTP %s, got %s)\n' "$label" "$expected_status" "${LAST_STATUS:-no request}"
      failed=$((failed + 1))
    fi
    return
  fi
  target="$1"
  shift
  if [[ "$target" != http://* && "$target" != https://* ]]; then
    target="$BASE_URL/$target"
  fi
  local status
  status="$(curl -sS -o "$RESPONSE" -w '%{http_code}' -b "$COOKIE_JAR" -c "$COOKIE_JAR" "$@" "$target")" || {
    LAST_STATUS=""
    printf 'FAIL %s (could not reach %s)\n' "$label" "$target"
    failed=$((failed + 1))
    return 1
  }
  LAST_STATUS="$status"
  if [[ "$status" == "$expected_status" ]] && python3 - "$RESPONSE" <<'PY'
import json, sys
try:
    value = json.load(open(sys.argv[1], encoding="utf-8"))
    assert isinstance(value, dict) and isinstance(value.get("success"), bool)
except Exception:
    sys.exit(1)
PY
  then
    printf 'PASS %s (HTTP %s)\n' "$label" "$status"
    passed=$((passed + 1))
  else
    printf 'FAIL %s (expected HTTP %s, got %s): ' "$label" "$expected_status" "$status"
    cat "$RESPONSE"
    printf '\n'
    failed=$((failed + 1))
    return 1
  fi
}

check_json() {
  local label="$1" expression="$2"
  if python3 - "$RESPONSE" "$expression" <<'PY'
import json, sys
payload = json.load(open(sys.argv[1], encoding="utf-8"))
checks = {
    "success": lambda: payload.get("success") is True,
    "failure": lambda: payload.get("success") is False,
    "logged_in": lambda: payload.get("data", {}).get("logged_in") is True,
    "logged_out": lambda: payload.get("data", {}).get("logged_in") is False,
    "created_contact": lambda: int(payload["data"]["id"]) > 0,
    "created_user": lambda: int(payload["data"]["id"]) > 0,
    "created_note": lambda: int(payload["data"]["id"]) > 0,
    "email_error": lambda: "email" in payload.get("errors", {}),
    "password_error": lambda: "password" in payload.get("errors", {}),
    "contact_errors": lambda: {"title", "firstname", "email", "telephone", "type", "assigned_to"}.issubset(payload.get("errors", {})),
    "empty_session": lambda: payload.get("data", {}).get("logged_in") is False,
}
try:
    assert checks[sys.argv[2]]()
except Exception:
    sys.exit(1)
PY
  then
    printf 'PASS %s\n' "$label"
    passed=$((passed + 1))
  else
    printf 'FAIL %s\n' "$label"
    failed=$((failed + 1))
  fi
}

contains_id() {
  local label="$1" wanted_id="$2"
  if python3 - "$RESPONSE" "$wanted_id" <<'PY'
import json, sys
payload = json.load(open(sys.argv[1], encoding="utf-8"))
assert any(str(row.get("id")) == sys.argv[2] for row in payload.get("data", []))
PY
  then
    printf 'PASS %s\n' "$label"
    passed=$((passed + 1))
  else
    printf 'FAIL %s\n' "$label"
    failed=$((failed + 1))
  fi
}

not_contains_id() {
  local label="$1" unwanted_id="$2"
  if python3 - "$RESPONSE" "$unwanted_id" <<'PY'
import json, sys
payload = json.load(open(sys.argv[1], encoding="utf-8"))
assert all(str(row.get("id")) != sys.argv[2] for row in payload.get("data", []))
PY
  then
    printf 'PASS %s\n' "$label"
    passed=$((passed + 1))
  else
    printf 'FAIL %s\n' "$label"
    failed=$((failed + 1))
  fi
}

json_request() {
  local method="$1" path="$2" payload="$3"
  local status
  if [[ "$method" == "GET" ]]; then
    status="$(curl -sS -X GET -b "$COOKIE_JAR" -c "$COOKIE_JAR" -o "$RESPONSE" -w '%{http_code}' "$BASE_URL/$path")" || status=""
  else
    status="$(curl -sS -X "$method" -H 'Content-Type: application/json' -d "$payload" \
      -b "$COOKIE_JAR" -c "$COOKIE_JAR" -o "$RESPONSE" -w '%{http_code}' "$BASE_URL/$path")" || status=""
  fi
  LAST_STATUS="$status"
}

printf 'Dolphin CRM API checks against %s\n' "$BASE_URL"
if command -v mysql >/dev/null 2>&1; then
  mysql --batch --skip-column-names dolphin_crm -e "SELECT COUNT(*) = 3 FROM information_schema.tables WHERE table_schema = 'dolphin_crm' AND table_name IN ('users','contacts','notes')" | grep -qx 1
  if [[ $? -eq 0 ]]; then
    printf 'PASS MySQL has users, contacts, and notes tables\n'
    passed=$((passed + 1))
  else
    printf 'FAIL MySQL schema tables\n'
    failed=$((failed + 1))
  fi
  mysql --batch --skip-column-names dolphin_crm -e "SELECT COUNT(*) = 1 FROM users WHERE email = 'admin@project2.com'" | grep -qx 1
  if [[ $? -eq 0 ]]; then
    printf 'PASS seeded admin user exists\n'
    passed=$((passed + 1))
  else
    printf 'FAIL seeded admin user\n'
    failed=$((failed + 1))
  fi
else
  printf 'SKIP MySQL CLI schema inspection (mysql client is unavailable)\n'
fi

request "logged-out contacts are protected" 401 api/contacts.php
request "logged-out contact details are protected" 401 api/contact.php?id=1
request "logged-out user management is protected" 401 api/users.php
request "logged-out dropdown is protected" 401 api/users.php?for=dropdown
request "logged-out contact creation is protected" 401 api/contact_create.php -X POST -H 'Content-Type: application/json' -d '{}'
request "logged-out contact update is protected" 401 api/contact_update.php -X POST -H 'Content-Type: application/json' -d '{}'
request "logged-out note creation is protected" 401 api/note_create.php -X POST -H 'Content-Type: application/json' -d '{}'
request "logged-out user creation is protected" 401 api/user_create.php -X POST -H 'Content-Type: application/json' -d '{}'

json_request POST api/login.php '{"email":"admin@project2.com","password":"wrong-password"}'
request "wrong admin password is rejected" 401
check_json "wrong-password response uses API error shape" failure

json_request POST api/login.php '{"email":"'\'' OR 1=1 --","password":"password123"}'
request "SQL injection login attempt is rejected" 422
check_json "SQL injection does not authenticate" failure

json_request POST api/login.php '{"email":"admin@project2.com","password":"password123"}'
request "seeded admin login succeeds" 200
check_json "admin session is established" logged_in
request "session endpoint reports admin session" 200 "$BASE_URL/api/session.php"
check_json "session endpoint marks user logged in" logged_in

for weak_password in 'lowercase8' 'NoNumberPass' 'Short1'; do
  payload="$(python3 - "$MEMBER_EMAIL" "$weak_password" <<'PY'
import json, sys
print(json.dumps({"firstname":"API","lastname":"Test","email":sys.argv[1],"password":sys.argv[2],"role":"Member"}))
PY
)"
  json_request POST api/user_create.php "$payload"
  request "weak password rejected ($weak_password)" 422
  check_json "weak password identifies password field" password_error
done

USER_PAYLOAD="$(python3 - "$MEMBER_EMAIL" <<'PY'
import json, sys
print(json.dumps({"firstname":"API","lastname":"Tester","email":sys.argv[1],"password":"StrongPass9","role":"Member"}))
PY
)"
json_request POST api/user_create.php "$USER_PAYLOAD"
request "valid member user can be created" 201
check_json "created user response includes an ID" created_user
MEMBER_ID="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["data"]["id"])' "$RESPONSE")"
if command -v mysql >/dev/null 2>&1; then
  STORED_HASH="$(mysql --batch --skip-column-names dolphin_crm -e "SELECT password FROM users WHERE email = '$MEMBER_EMAIL' LIMIT 1")"
  if [[ "$STORED_HASH" == \$* && "$STORED_HASH" != "StrongPass9" ]]; then
    printf 'PASS created user password is stored as a hash\n'
    passed=$((passed + 1))
  else
    printf 'FAIL created user password hash\n'
    failed=$((failed + 1))
  fi
fi

json_request POST api/user_create.php "$USER_PAYLOAD"
request "duplicate user email is rejected" 422
check_json "duplicate email identifies email field" email_error

request "admin can view full user list" 200 "$BASE_URL/api/users.php"
check_json "user list response uses success shape" success

LEAD_PAYLOAD="$(python3 - "$MEMBER_ID" <<'PY'
import json, sys
print(json.dumps({"title":"Dr","firstname":"Script","lastname":"Contact","email":f"script-contact-{sys.argv[1]}@example.test","telephone":"555-0101","company":"<script>alert(1)</script>","type":"Sales Lead","assigned_to":int(sys.argv[1])}))
PY
)"
json_request POST api/contact_create.php "$LEAD_PAYLOAD"
request "valid sales contact can be created" 201
check_json "created lead response includes an ID" created_contact
LEAD_ID="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["data"]["id"])' "$RESPONSE")"

SUPPORT_PAYLOAD="$(python3 - "$MEMBER_ID" <<'PY'
import json, sys
print(json.dumps({"title":"Ms","firstname":"Support","lastname":"Contact","email":f"support-contact-{sys.argv[1]}@example.test","telephone":"555-0102","company":"Example Co","type":"Support","assigned_to":int(sys.argv[1])}))
PY
)"
json_request POST api/contact_create.php "$SUPPORT_PAYLOAD"
request "valid support contact can be created" 201
check_json "created support response includes an ID" created_contact
SUPPORT_ID="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["data"]["id"])' "$RESPONSE")"

json_request POST api/contact_create.php '{"title":"Invalid","firstname":"","lastname":"Bad","email":"nope","telephone":"1","company":"Bad","type":"Other","assigned_to":999999}'
request "invalid contact fields are rejected" 422
check_json "invalid contact returns field-level errors" contact_errors

request "all contacts filter responds" 200 "$BASE_URL/api/contacts.php?filter=all"
contains_id "all filter includes new sales contact" "$LEAD_ID"
contains_id "all filter includes new support contact" "$SUPPORT_ID"
request "sales filter responds" 200 "$BASE_URL/api/contacts.php?filter=sales"
contains_id "sales filter includes sales lead" "$LEAD_ID"
not_contains_id "sales filter excludes support contacts" "$SUPPORT_ID"
request "support filter responds" 200 "$BASE_URL/api/contacts.php?filter=support"
contains_id "support filter includes support contact" "$SUPPORT_ID"
not_contains_id "support filter excludes sales leads" "$LEAD_ID"
request "invalid filter is rejected" 400 "$BASE_URL/api/contacts.php?filter=bad"
request "SQL injection-shaped filter is rejected" 400 "$BASE_URL/api/contacts.php?filter=%27%20OR%201%3D1%20--"

request "contact details load" 200 "$BASE_URL/api/contact.php?id=$LEAD_ID"
if python3 - "$RESPONSE" <<'PY'
import json, sys
data = json.load(open(sys.argv[1], encoding="utf-8"))["data"]
assert data["company"] == "<script>alert(1)</script>"
assert data["created_by_name"] and data["assigned_to_name"]
PY
then
  printf 'PASS contact text is preserved as data and names are joined\n'
  passed=$((passed + 1))
else
  printf 'FAIL contact detail data and XSS payload safety\n'
  failed=$((failed + 1))
fi
request "missing contact details return 404" 404 "$BASE_URL/api/contact.php?id=999999"
request "updating a missing contact returns 404" 404 "$BASE_URL/api/contact_update.php" \
  -X POST -H 'Content-Type: application/json' -d '{"action":"assign_me","contact_id":999999}'
request "adding a note to a missing contact returns 404" 404 "$BASE_URL/api/note_create.php" \
  -X POST -H 'Content-Type: application/json' -d '{"contact_id":999999,"comment":"No such contact"}'

sleep 1
json_request POST api/contact_update.php "{\"action\":\"assign_me\",\"contact_id\":$LEAD_ID}"
request "assign to current user succeeds" 200
request "assigned contact details refresh" 200 "$BASE_URL/api/contact.php?id=$LEAD_ID"
if python3 - "$RESPONSE" "$LEAD_ID" <<'PY'
import json, sys
data = json.load(open(sys.argv[1], encoding="utf-8"))["data"]
assert str(data["assigned_to"]) != ""
assert data["assigned_to_name"] == "Admin User"
assert data["updated_at"] > data["created_at"]
PY
then
  printf 'PASS assignment changes assignee and updates contact timestamp\n'
  passed=$((passed + 1))
else
  printf 'FAIL assignment details or updated_at\n'
  failed=$((failed + 1))
fi

sleep 1
BEFORE_SWITCH_UPDATED="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["data"]["updated_at"])' "$RESPONSE")"
sleep 1
json_request POST api/contact_update.php "{\"action\":\"switch_type\",\"contact_id\":$LEAD_ID}"
request "contact type toggle succeeds" 200
request "contact details reflect switched type" 200 "$BASE_URL/api/contact.php?id=$LEAD_ID"
if python3 - "$RESPONSE" "$BEFORE_SWITCH_UPDATED" <<'PY'
import json, sys
data = json.load(open(sys.argv[1], encoding="utf-8"))["data"]
assert data["type"] == "Support"
assert data["updated_at"] > sys.argv[2]
PY
then
  printf 'PASS switch_type changes contact type and updated_at\n'
  passed=$((passed + 1))
else
  printf 'FAIL switch_type did not change contact type\n'
  failed=$((failed + 1))
fi

BEFORE_NOTE_UPDATED="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["data"]["updated_at"])' "$RESPONSE")"
sleep 1
NOTE_PAYLOAD="$(python3 - "$LEAD_ID" <<'PY'
import json, sys
print(json.dumps({"contact_id":int(sys.argv[1]),"comment":"<script>alert(1)</script> ' OR 1=1 --"}))
PY
)"
json_request POST api/note_create.php "$NOTE_PAYLOAD"
request "XSS and SQL-like note text is accepted safely" 201
check_json "created note response includes an ID" created_note
request "contact detail includes newly-added note" 200 "$BASE_URL/api/contact.php?id=$LEAD_ID"
if python3 - "$RESPONSE" "$BEFORE_NOTE_UPDATED" <<'PY'
import json, sys
data = json.load(open(sys.argv[1], encoding="utf-8"))["data"]
assert data["notes"][-1]["comment"] == "<script>alert(1)</script> ' OR 1=1 --"
assert data["notes"][-1]["author_name"] == "Admin User"
assert data["updated_at"] > sys.argv[2]
PY
then
  printf 'PASS note text is retained safely with author and updated_at\n'
  passed=$((passed + 1))
else
  printf 'FAIL note content or author\n'
  failed=$((failed + 1))
fi

json_request POST api/login.php "{\"email\":\"$MEMBER_EMAIL\",\"password\":\"StrongPass9\"}"
request "created user can log in (stored password verifies)" 200
check_json "created member session is established" logged_in
request "member cannot access user management" 403 "$BASE_URL/api/users.php"
request "member cannot create users" 403 "$BASE_URL/api/user_create.php" -X POST \
  -H 'Content-Type: application/json' \
  -d '{"firstname":"No","lastname":"Access","email":"no-access@example.test","password":"StrongPass9","role":"Admin"}'
request "member can fetch assignment dropdown names" 200 "$BASE_URL/api/users.php?for=dropdown"
request "mine filter responds for member" 200 "$BASE_URL/api/contacts.php?filter=mine"
contains_id "mine filter includes contact assigned to member" "$SUPPORT_ID"
not_contains_id "mine filter excludes contact assigned to admin" "$LEAD_ID"

json_request GET api/logout.php ''
request "logout succeeds" 200
check_json "logout response marks session inactive" logged_out
request "session check is logged out after logout" 200 "$BASE_URL/api/session.php"
check_json "session endpoint confirms logout" empty_session
request "protected endpoint rejects request after logout" 401 "$BASE_URL/api/contacts.php"

printf '\nResults: %s passed, %s failed\n' "$passed" "$failed"
[[ "$failed" -eq 0 ]]
