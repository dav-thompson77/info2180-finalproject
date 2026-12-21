# Dolphin CRM

A PHP, MySQL, and vanilla JavaScript CRM for managing contacts, assignments, and notes. Navigation uses hash routes and all page data and form submissions use `fetch`, so the application does not perform full-page navigation after it has loaded.

## Setup

1. Install PHP with PDO MySQL support and MySQL.
2. Create and seed the database by importing the project schema:

   ```sh
   mysql -u root -p < schema.sql
   ```

   This creates the `dolphin_crm` database and its `users`, `contacts`, and `notes` tables.
3. Configure the host, database name, username, and password in [database.php](database.php) for your local MySQL installation.
4. From the project directory, start PHP's development server:

   ```sh
   php -S localhost:8000
   ```

5. Open <http://localhost:8000>.

## Admin login

- Email: `admin@project2.com`
- Password: `password123`

The seed password is stored as a `password_hash()` bcrypt hash; it can be checked in PHP with `password_verify('password123', $hash)`.

## API

All endpoints are under `api/` and return JSON. Authenticated endpoints use the PHP session cookie. The `GET /api/users.php?for=dropdown` endpoint is available to any signed-in user for the contact assignment selector; the full users list and user creation are Admin-only.

## Tests

With the schema imported and the PHP server running, execute:

```sh
tests/test_api.sh
```

Set `BASE_URL` to test another local server URL. The script uses a cookie jar to cover authentication, authorization, input errors, contact filters and updates, notes, injection-shaped strings, and logout. If the `mysql` CLI is installed, it also checks that all three schema tables exist.