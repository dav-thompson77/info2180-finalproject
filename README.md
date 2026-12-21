# Dolphin CRM

A lightweight CRM built with PHP, MySQL, and vanilla JavaScript.

## Setup

1. Install PHP with PDO MySQL support and MySQL.
2. Import the database schema:

   ```sh
   mysql -u root -p < schema.sql
   ```

3. Configure the local database connection in `database.php`. Keep real credentials out of version control.
4. Start the app from this directory:

   ```sh
   php -S localhost:8000
   ```

5. Open <http://localhost:8000>.

## Tests

With the database ready and the PHP server running:

```sh
tests/test_api.sh
```

Set `BASE_URL` to test a different server address.
