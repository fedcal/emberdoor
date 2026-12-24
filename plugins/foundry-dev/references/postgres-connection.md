# Connecting to PostgreSQL without a password on the command line

A connection address that carries the password, given to `psql` or `pg_dump`, is an argument, and
the process list shows it. Connect by service name, with the password in a file.

`~/.pg_service.conf` (Windows: `%APPDATA%\postgresql\.pg_service.conf`), no password in it:

```ini
[app_dev]
host=localhost
port=5432
dbname=app
user=app
```

The password file is `~/.pgpass` (Windows: `%APPDATA%\postgresql\pgpass.conf`), one line per
connection, in the order host, port, database, user, password, separated by colons. Write it in an
editor, not in a command.

Then `psql service=app_dev`. `app_dev` and `prod_readonly` in the instructions are example names:
use the services the project defines, and ask for one if there is none.

| Form | What it exposes |
|---|---|
| Password file | Plain text on disk, readable by every program running as you, including commands Claude runs. On Unix `chmod 600`, or PostgreSQL ignores the file. On Windows no permission check is made |
| Service file (`PGSERVICE`, `PGSERVICEFILE`) | Host and user names on disk. Keep the password out of it |
| `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER` | Visible to every child process. None is a secret by itself |
| `PGPASSWORD` | PostgreSQL does not recommend it: some systems let other users see a process's environment |

Sources, read on 2026-12-24:
<https://www.postgresql.org/docs/current/libpq-pgpass.html>,
<https://www.postgresql.org/docs/current/libpq-pgservice.html>,
<https://www.postgresql.org/docs/current/libpq-envars.html>.
